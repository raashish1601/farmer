/**
 * Vehicle Routing Problem (VRP) Solver
 * Optimizes truck routes using nearest neighbor + 2-opt improvement
 */
class VRPSolver {
  /**
   * Solve VRP for multiple farmers
   * @param {Array} locations - Array of {id, lat, lng, ...} including depot
   * @param {number} vehicleCapacity - Number of farmers per vehicle
   * @param {Object} depot - Starting point {lat, lng}
   * @returns {Object} Optimized routes
   */
  solve(locations, vehicleCapacity, depot) {
    if (locations.length === 0) {
      return { routes: [], totalDistance: 0 };
    }

    // Separate depot from locations
    const customers = locations.filter(loc => 
      loc.lat !== depot.lat || loc.lng !== depot.lng
    );

    if (customers.length === 0) {
      return { routes: [[depot]], totalDistance: 0 };
    }

    // Calculate number of vehicles needed
    const numVehicles = Math.ceil(customers.length / vehicleCapacity);
    const routes = [];

    // Distribute customers to vehicles using clustering
    const customerGroups = this.distributeCustomers(customers, numVehicles);

    // Solve TSP for each vehicle
    let totalDistance = 0;
    for (const group of customerGroups) {
      const route = this.solveTSP([depot, ...group, depot]);
      const distance = this.calculateRouteDistance(route);
      totalDistance += distance;
      routes.push(route);
    }

    // Apply 2-opt improvement
    const improvedRoutes = routes.map(route => this.twoOpt(route));
    const improvedDistance = improvedRoutes.reduce(
      (sum, route) => sum + this.calculateRouteDistance(route),
      0
    );

    return {
      routes: improvedRoutes,
      totalDistance: improvedDistance,
      numVehicles: numVehicles
    };
  }

  /**
   * Distribute customers to vehicles (simple round-robin)
   */
  distributeCustomers(customers, numVehicles) {
    const groups = Array(numVehicles).fill(null).map(() => []);
    for (let i = 0; i < customers.length; i++) {
      groups[i % numVehicles].push(customers[i]);
    }
    return groups;
  }

  /**
   * Solve Traveling Salesman Problem using nearest neighbor
   */
  solveTSP(locations) {
    if (locations.length <= 2) {
      return [...locations];
    }

    const route = [locations[0]]; // Start with first location (depot)
    const remaining = locations.slice(1);
    const visited = new Set([0]);

    while (remaining.length > 0) {
      let nearestIdx = 0;
      let nearestDist = Infinity;
      const current = route[route.length - 1];

      for (let i = 0; i < remaining.length; i++) {
        const dist = this.distance(current, remaining[i]);
        if (dist < nearestDist) {
          nearestDist = dist;
          nearestIdx = i;
        }
      }

      route.push(remaining[nearestIdx]);
      remaining.splice(nearestIdx, 1);
    }

    // Return to start if not already there
    if (route[route.length - 1] !== route[0]) {
      route.push(route[0]);
    }

    return route;
  }

  /**
   * 2-opt improvement algorithm
   */
  twoOpt(route) {
    if (route.length <= 3) return route;

    let improved = true;
    let bestRoute = [...route];
    let bestDistance = this.calculateRouteDistance(bestRoute);

    while (improved) {
      improved = false;
      for (let i = 1; i < route.length - 2; i++) {
        for (let j = i + 1; j < route.length; j++) {
          if (j - i === 1) continue;

          const newRoute = this.twoOptSwap(bestRoute, i, j);
          const newDistance = this.calculateRouteDistance(newRoute);

          if (newDistance < bestDistance) {
            bestRoute = newRoute;
            bestDistance = newDistance;
            improved = true;
          }
        }
      }
      route = bestRoute;
    }

    return bestRoute;
  }

  /**
   * Perform 2-opt swap
   */
  twoOptSwap(route, i, j) {
    const newRoute = [
      ...route.slice(0, i),
      ...route.slice(i, j + 1).reverse(),
      ...route.slice(j + 1)
    ];
    return newRoute;
  }

  /**
   * Calculate total distance of a route
   */
  calculateRouteDistance(route) {
    let total = 0;
    for (let i = 0; i < route.length - 1; i++) {
      total += this.distance(route[i], route[i + 1]);
    }
    return total;
  }

  /**
   * Haversine distance between two points (km)
   */
  distance(point1, point2) {
    const R = 6371; // Earth radius in km
    const dLat = this.toRad(point2.lat - point1.lat);
    const dLng = this.toRad(point2.lng - point1.lng);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(point1.lat)) * Math.cos(this.toRad(point2.lat)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  toRad(degrees) {
    return degrees * (Math.PI / 180);
  }

  /**
   * Update route when new farmer joins (Dynamic VRP)
   */
  updateRouteWithNewFarmer(existingRoute, newFarmer, vehicleCapacity) {
    // Find best insertion point
    let bestPosition = 1; // After depot
    let bestIncrease = Infinity;

    for (let i = 1; i < existingRoute.length; i++) {
      const increase = this.calculateInsertionCost(
        existingRoute[i - 1],
        newFarmer,
        existingRoute[i]
      );
      if (increase < bestIncrease) {
        bestIncrease = increase;
        bestPosition = i;
      }
    }

    // Insert at best position
    const newRoute = [
      ...existingRoute.slice(0, bestPosition),
      newFarmer,
      ...existingRoute.slice(bestPosition)
    ];

    // Re-optimize with 2-opt
    return this.twoOpt(newRoute);
  }

  calculateInsertionCost(point1, newPoint, point2) {
    const originalDist = this.distance(point1, point2);
    const newDist = this.distance(point1, newPoint) + this.distance(newPoint, point2);
    return newDist - originalDist;
  }
}

module.exports = new VRPSolver();

