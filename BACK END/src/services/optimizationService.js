const geocodingService = require('./geocodingService');
const weatherService = require('./weatherService');
const clusteringService = require('./clusteringService');
const routeSimilarityService = require('./routeSimilarityService');
const vrpSolver = require('./vrpSolver');
const matchingService = require('./matchingService');
const costSplittingService = require('./costSplittingService');
const User = require('../models/User');

/**
 * Main Optimization Service
 * Orchestrates all optimization algorithms (CIR - Complete Intelligent Routing)
 */
class OptimizationService {
  /**
   * Complete optimization for a pool
   * @param {Object} pool - Pool object
   * @param {Array} allPools - All open pools for clustering
   * @returns {Object} Optimized pool data
   */
  async optimizePool(pool, allPools = []) {
    try {
      // Step 1: Geocode locations
      const geocodedData = await this.geocodePoolLocations(pool);

      // Step 2: Weather check
      const weatherData = await this.checkWeather(pool, geocodedData);

      // Step 3: Get all participants
      const participants = await this.getParticipants(pool);

      // Step 4: Clustering - Group farmers going in same direction
      const clusters = await this.clusterFarmers(participants, allPools);

      // Step 5: Route optimization using VRP
      const optimizedRoute = await this.optimizeRoute(participants, geocodedData);

      // Step 6: Cost splitting using Shapley value
      const costDistribution = await this.calculateFairCosts(
        participants,
        pool.estimatedCost,
        optimizedRoute
      );

      return {
        geocodedData,
        weatherData,
        clusters,
        optimizedRoute,
        costDistribution,
        optimized: true
      };
    } catch (error) {
      console.error('Optimization error:', error);
      throw error;
    }
  }

  /**
   * Geocode pool locations
   */
  async geocodePoolLocations(pool) {
    const fromCoords = await geocodingService.getCoordinatesFromPincode(pool.route.fromPincode);
    const toCoords = await geocodingService.geocode(pool.route.to);

    return {
      from: fromCoords,
      to: toCoords
    };
  }

  /**
   * Check weather for transport date
   */
  async checkWeather(pool, geocodedData) {
    const avgLat = (geocodedData.from.lat + geocodedData.to.lat) / 2;
    const avgLng = (geocodedData.from.lng + geocodedData.to.lng) / 2;

    return await weatherService.checkWeatherForTransport(avgLat, avgLng, pool.date);
  }

  /**
   * Get all participants (creator + joined farmers)
   */
  async getParticipants(pool) {
    const creator = await User.findById(pool.creatorId);
    const joinedFarmers = await User.find({
      _id: { $in: pool.joinedFarmers.map(f => f.farmerId) }
    });

    const participants = [
      {
        id: creator._id,
        name: creator.name,
        lat: null, // Will be geocoded
        lng: null,
        pincode: creator.location.pincode,
        isCreator: true
      },
      ...joinedFarmers.map(farmer => ({
        id: farmer._id,
        name: farmer.name,
        lat: null,
        lng: null,
        pincode: farmer.location.pincode,
        isCreator: false
      }))
    ];

    // Geocode participant locations
    for (const participant of participants) {
      const coords = await geocodingService.getCoordinatesFromPincode(participant.pincode);
      participant.lat = coords.lat;
      participant.lng = coords.lng;
    }

    return participants;
  }

  /**
   * Cluster farmers using DBSCAN
   */
  async clusterFarmers(participants, allPools) {
    if (participants.length < 2) {
      return { clusters: [participants], noise: [] };
    }

    // Use DBSCAN to cluster farmers by location
    const result = clusteringService.dbscan(participants, 10, 2); // 10km radius, min 2 farmers

    return result;
  }

  /**
   * Optimize route using VRP solver
   */
  async optimizeRoute(participants, geocodedData) {
    if (participants.length === 0) {
      return { waypoints: [], totalDistance: 0 };
    }

    // Create locations array (depot + participants)
    const depot = {
      id: 'depot',
      lat: geocodedData.from.lat,
      lng: geocodedData.from.lng
    };

    const locations = [
      depot,
      ...participants.map(p => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng
      })),
      {
        id: 'destination',
        lat: geocodedData.to.lat,
        lng: geocodedData.to.lng
      }
    ];

    // Solve VRP
    const solution = vrpSolver.solve(locations, 6, depot); // Capacity of 6

    // Format waypoints
    const waypoints = [];
    let order = 0;

    for (const route of solution.routes) {
      for (let i = 1; i < route.length - 1; i++) { // Skip depot at start and end
        const point = route[i];
        if (point.id !== 'depot' && point.id !== 'destination') {
          const participant = participants.find(p => p.id.toString() === point.id.toString());
          if (participant) {
            waypoints.push({
              farmerId: participant.id,
              lat: point.lat,
              lng: point.lng,
              order: order++,
              distance: 0 // Will be calculated
            });
          }
        }
      }
    }

    // Calculate distances
    for (let i = 0; i < waypoints.length; i++) {
      if (i === 0) {
        waypoints[i].distance = geocodingService.calculateDistance(
          depot.lat, depot.lng,
          waypoints[i].lat, waypoints[i].lng
        );
      } else {
        waypoints[i].distance = geocodingService.calculateDistance(
          waypoints[i - 1].lat, waypoints[i - 1].lng,
          waypoints[i].lat, waypoints[i].lng
        );
      }
    }

    // Add destination distance
    const totalDistance = solution.totalDistance;

    return {
      waypoints,
      totalDistance,
      estimatedTime: Math.ceil(totalDistance / 40 * 60), // Assume 40 km/h average, convert to minutes
      optimizedAt: new Date()
    };
  }

  /**
   * Calculate fair cost distribution using Shapley value
   */
  async calculateFairCosts(participants, totalCost, optimizedRoute) {
    if (participants.length === 0) {
      return {};
    }

    // Create distance map
    const distances = {};
    optimizedRoute.waypoints.forEach(waypoint => {
      distances[waypoint.farmerId] = waypoint.distance;
    });

    // Use simplified Shapley value approximation
    const costDistribution = costSplittingService.calculateShapleyValueApprox(
      participants,
      totalCost,
      distances
    );

    return costDistribution;
  }

  /**
   * Update route when new farmer joins (Dynamic VRP)
   */
  async updateRouteWithNewFarmer(pool, newFarmerId) {
    const participants = await this.getParticipants(pool);
    const newFarmer = await User.findById(newFarmerId);
    
    if (!newFarmer) {
      throw new Error('Farmer not found');
    }

    // Geocode new farmer location
    const coords = await geocodingService.getCoordinatesFromPincode(newFarmer.location.pincode);
    const newFarmerLocation = {
      id: newFarmer._id,
      lat: coords.lat,
      lng: coords.lng
    };

    // Get existing route
    const geocodedData = await this.geocodePoolLocations(pool);
    const existingRoute = pool.optimizedRoute?.waypoints || [];

    // Update route using dynamic VRP
    const updatedRoute = vrpSolver.updateRouteWithNewFarmer(
      existingRoute.map(wp => ({ lat: wp.lat, lng: wp.lng })),
      newFarmerLocation,
      6 // capacity
    );

    // Recalculate distances and costs
    const optimizedRoute = await this.optimizeRoute(participants, geocodedData);
    const costDistribution = await this.calculateFairCosts(
      participants,
      pool.estimatedCost,
      optimizedRoute
    );

    return {
      optimizedRoute,
      costDistribution
    };
  }

  /**
   * Find overlapping routes using route similarity
   */
  async findOverlappingRoutes(pools) {
    const routes = pools.map(pool => ({
      id: pool._id,
      points: [
        { lat: pool.route.fromCoordinates?.lat, lng: pool.route.fromCoordinates?.lng },
        { lat: pool.route.toCoordinates?.lat, lng: pool.route.toCoordinates?.lng }
      ]
    }));

    return routeSimilarityService.findOverlappingRoutes(routes, 0.7);
  }
}

module.exports = new OptimizationService();

