const geocodingService = require('./geocodingService');
const clusteringService = require('./clusteringService');
const routeSimilarityService = require('./routeSimilarityService');
const matchingService = require('./matchingService');
const Pool = require('../models/Pool');
const User = require('../models/User');

/**
 * Route Matching Service
 * Finds farmers going in similar directions and suggests pools to join
 */
class RouteMatchingService {
  /**
   * Find pools going in similar direction
   * @param {Object} fromLocation - {lat, lng} or {pincode}
   * @param {Object} toLocation - {lat, lng} or {pincode}
   * @param {Date} date - Travel date
   * @param {number} maxDistance - Max distance for similar direction (km)
   * @returns {Array} Suggested pools
   */
  async findSimilarDirectionPools(fromLocation, toLocation, date, maxDistance = 300) {
    try {
      // Get all open pools for the same date
      const allPools = await Pool.find({
        status: { $in: ['Open', 'WeatherBlocked'] },
        date: {
          $gte: new Date(date.setHours(0, 0, 0, 0)),
          $lt: new Date(date.setHours(23, 59, 59, 999))
        }
      })
        .populate('creatorId', 'name location')
        .populate('joinedFarmers.farmerId', 'name location');

      if (allPools.length === 0) {
        return [];
      }

      // Geocode the search locations if needed
      let fromCoords, toCoords;
      if (fromLocation.pincode) {
        fromCoords = await geocodingService.getCoordinatesFromPincode(fromLocation.pincode);
      } else {
        fromCoords = fromLocation;
      }

      if (toLocation.pincode) {
        toCoords = await geocodingService.getCoordinatesFromPincode(toLocation.pincode);
      } else if (toLocation.address) {
        toCoords = await geocodingService.geocode(toLocation.address);
      } else {
        toCoords = toLocation;
      }

      // Calculate direction vector for search route
      const searchDirection = this.calculateDirectionVector(fromCoords, toCoords);
      const searchDistance = geocodingService.calculateDistance(
        fromCoords.lat, fromCoords.lng,
        toCoords.lat, toCoords.lng
      );

      // Score each pool based on direction similarity
      const scoredPools = [];

      for (const pool of allPools) {
        // Get pool coordinates
        let poolFromCoords = pool.route.fromCoordinates;
        let poolToCoords = pool.route.toCoordinates;

        // Geocode if coordinates not available
        if (!poolFromCoords || !poolFromCoords.lat) {
          poolFromCoords = await geocodingService.getCoordinatesFromPincode(pool.route.fromPincode);
          pool.route.fromCoordinates = poolFromCoords;
        }

        if (!poolToCoords || !poolToCoords.lat) {
          poolToCoords = await geocodingService.geocode(pool.route.to);
          pool.route.toCoordinates = poolToCoords;
          await pool.save();
        }

        // Calculate direction similarity
        const poolDirection = this.calculateDirectionVector(poolFromCoords, poolToCoords);
        const directionSimilarity = this.calculateDirectionSimilarity(searchDirection, poolDirection);

        // Calculate distance from search origin to pool origin
        const originDistance = geocodingService.calculateDistance(
          fromCoords.lat, fromCoords.lng,
          poolFromCoords.lat, poolFromCoords.lng
        );

        // Distance between destinations (very important for far origins)
        const destinationDistance = geocodingService.calculateDistance(
          toCoords.lat, toCoords.lng,
          poolToCoords.lat, poolToCoords.lng
        );

        // Calculate route overlap
        const routeOverlap = this.calculateRouteOverlap(
          { from: fromCoords, to: toCoords },
          { from: poolFromCoords, to: poolToCoords }
        );

        // Calculate similarity score (0-1)
        const similarityScore = this.calculateSimilarityScore({
          directionSimilarity,
          originDistance,
          destinationDistance,
          routeOverlap,
          maxDistance
        });

        if (similarityScore > 0.3) { // Only include if similarity > 30%
          scoredPools.push({
            pool,
            similarityScore,
            directionSimilarity,
            originDistance,
            destinationDistance,
            routeOverlap,
            matchReason: this.getMatchReason(directionSimilarity, originDistance, destinationDistance, routeOverlap)
          });
        }
      }

      // Sort by similarity score (highest first)
      scoredPools.sort((a, b) => b.similarityScore - a.similarityScore);

      return scoredPools.slice(0, 10); // Return top 10 matches
    } catch (error) {
      console.error('Error finding similar direction pools:', error);
      return [];
    }
  }

  /**
   * Calculate direction vector (normalized)
   */
  calculateDirectionVector(from, to) {
    const dx = to.lng - from.lng;
    const dy = to.lat - from.lat;
    const magnitude = Math.sqrt(dx * dx + dy * dy);
    
    if (magnitude === 0) {
      return { x: 0, y: 0 };
    }

    return {
      x: dx / magnitude,
      y: dy / magnitude
    };
  }

  /**
   * Calculate direction similarity using dot product
   * Returns value between -1 (opposite) and 1 (same direction)
   */
  calculateDirectionSimilarity(dir1, dir2) {
    const dotProduct = dir1.x * dir2.x + dir1.y * dir2.y;
    // Convert to 0-1 scale (0 = perpendicular, 1 = same direction)
    return (dotProduct + 1) / 2;
  }

  /**
   * Calculate route overlap percentage
   */
  calculateRouteOverlap(route1, route2) {
    // Check if routes share origin or destination
    const originDistance = geocodingService.calculateDistance(
      route1.from.lat, route1.from.lng,
      route2.from.lat, route2.from.lng
    );
    const destDistance = geocodingService.calculateDistance(
      route1.to.lat, route1.to.lng,
      route2.to.lat, route2.to.lng
    );

    // Check if routes cross each other (simplified)
    const mid1 = {
      lat: (route1.from.lat + route1.to.lat) / 2,
      lng: (route1.from.lng + route1.to.lng) / 2
    };
    const mid2 = {
      lat: (route2.from.lat + route2.to.lat) / 2,
      lng: (route2.from.lng + route2.to.lng) / 2
    };
    const midDistance = geocodingService.calculateDistance(mid1.lat, mid1.lng, mid2.lat, mid2.lng);

    // Calculate overlap score
    const maxDistance = Math.max(
      geocodingService.calculateDistance(route1.from.lat, route1.from.lng, route1.to.lat, route1.to.lng),
      geocodingService.calculateDistance(route2.from.lat, route2.from.lng, route2.to.lat, route2.to.lng)
    );

    const overlapScore = 1 - Math.min(originDistance, destDistance, midDistance) / (maxDistance || 1);
    return Math.max(0, Math.min(1, overlapScore));
  }

  /**
   * Calculate overall similarity score
   */
  calculateSimilarityScore({ directionSimilarity, originDistance, destinationDistance, routeOverlap, maxDistance }) {
    // Weight factors (destination is critical)
    const directionWeight = 0.35;
    const originWeight = 0.2;
    const destinationWeight = 0.3;
    const overlapWeight = 0.15;

    // Normalize origin/destination distance (closer = higher score)
    const originScore = Math.max(0, 1 - (originDistance / maxDistance));
    const destScore = Math.max(0, 1 - (destinationDistance / maxDistance));

    // Combine scores
    const score = 
      (directionSimilarity * directionWeight) +
      (originScore * originWeight) +
      (destScore * destinationWeight) +
      (routeOverlap * overlapWeight);

    return score;
  }

  /**
   * Get match reason for display
   */
  getMatchReason(directionSimilarity, originDistance, destinationDistance, routeOverlap) {
    if (destinationDistance < 25 && directionSimilarity > 0.7) {
      return 'Same destination';
    } else if (originDistance < 10 && directionSimilarity > 0.8) {
      return 'Same origin and direction';
    } else if (directionSimilarity > 0.9) {
      return 'Very similar direction';
    } else if (routeOverlap > 0.7) {
      return 'Routes overlap significantly';
    } else if (originDistance < 20) {
      return 'Nearby origin point';
    } else {
      return 'Similar direction';
    }
  }

  /**
   * Cluster farmers by direction using DBSCAN
   * @param {Array} pools - Array of pools
   * @returns {Object} Clustered pools
   */
  async clusterPoolsByDirection(pools) {
    if (pools.length < 2) {
      return { clusters: [pools], noise: [] };
    }

    // Prepare points for clustering (using route midpoints and directions)
    const points = [];
    for (const pool of pools) {
      if (pool.route.fromCoordinates && pool.route.toCoordinates) {
        const midLat = (pool.route.fromCoordinates.lat + pool.route.toCoordinates.lat) / 2;
        const midLng = (pool.route.fromCoordinates.lng + pool.route.toCoordinates.lng) / 2;
        const direction = this.calculateDirectionVector(
          pool.route.fromCoordinates,
          pool.route.toCoordinates
        );

        points.push({
          id: pool._id,
          lat: midLat,
          lng: midLng,
          directionX: direction.x,
          directionY: direction.y,
          pool: pool
        });
      }
    }

    // Use DBSCAN to cluster
    const result = clusteringService.dbscan(points, 30, 2); // 30km radius, min 2 pools

    return result;
  }

  /**
   * Match farmer to best pool using Hungarian algorithm
   * @param {Object} farmerRoute - {from: {lat, lng}, to: {lat, lng}}
   * @param {Array} availablePools - Array of pools
   * @returns {Object} Best match
   */
  async matchFarmerToPool(farmerRoute, availablePools) {
    if (availablePools.length === 0) {
      return null;
    }

    // Calculate cost matrix (lower cost = better match)
    const costs = [];
    for (const pool of availablePools) {
      let poolFrom = pool.route.fromCoordinates;
      let poolTo = pool.route.toCoordinates;

      // Ensure coordinates exist
      if (!poolFrom || !poolFrom.lat) {
        poolFrom = await geocodingService.getCoordinatesFromPincode(pool.route.fromPincode);
        pool.route.fromCoordinates = poolFrom;
      }
      if (!poolTo || !poolTo.lat) {
        poolTo = await geocodingService.geocode(pool.route.to);
        pool.route.toCoordinates = poolTo;
        await pool.save();
      }

      // Cost = distance from farmer origin to pool origin + direction mismatch + destination gap
      const originDistance = geocodingService.calculateDistance(
        farmerRoute.from.lat, farmerRoute.from.lng,
        poolFrom.lat, poolFrom.lng
      );

      const farmerDir = this.calculateDirectionVector(farmerRoute.from, farmerRoute.to);
      const poolDir = this.calculateDirectionVector(poolFrom, poolTo);
      const directionMismatch = 1 - this.calculateDirectionSimilarity(farmerDir, poolDir);

      const destinationGap = geocodingService.calculateDistance(
        farmerRoute.to.lat, farmerRoute.to.lng,
        poolTo.lat, poolTo.lng
      );

      // Combined cost
      const cost = originDistance + (directionMismatch * 80) + (destinationGap * 1.5);
      costs.push(cost);
    }

    // Find best match (lowest cost)
    let bestIndex = 0;
    let bestCost = costs[0];

    for (let i = 1; i < costs.length; i++) {
      if (costs[i] < bestCost) {
        bestCost = costs[i];
        bestIndex = i;
      }
    }

    const maxCost = Math.max(...costs);
    // If only one candidate, consider it a perfect match (score 1)
    const matchScore = costs.length === 1 ? 1 : (maxCost ? 1 - (bestCost / maxCost) : 1);

    return {
      pool: availablePools[bestIndex],
      matchScore: matchScore,
      cost: bestCost
    };
  }
}

module.exports = new RouteMatchingService();

