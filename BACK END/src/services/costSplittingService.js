/**
 * Cost Splitting Service using Shapley Value
 * Fairly distributes transport costs among farmers based on game theory
 */
class CostSplittingService {
  /**
   * Calculate Shapley value for each farmer
   * @param {Array} farmers - Array of {id, distance, ...} objects
   * @param {Function} costFunction - Function that calculates cost for a subset of farmers
   * @returns {Object} Shapley values for each farmer
   */
  calculateShapleyValue(farmers, costFunction) {
    if (farmers.length === 0) return {};
    if (farmers.length === 1) {
      return { [farmers[0].id]: costFunction([farmers[0]]) };
    }

    const shapleyValues = {};
    const n = farmers.length;

    // Initialize Shapley values
    farmers.forEach(farmer => {
      shapleyValues[farmer.id] = 0;
    });

    // Calculate Shapley value for each farmer
    for (const farmer of farmers) {
      let shapleyValue = 0;

      // Generate all possible coalitions (subsets) without this farmer
      const otherFarmers = farmers.filter(f => f.id !== farmer.id);
      const coalitions = this.generateSubsets(otherFarmers);

      for (const coalition of coalitions) {
        const coalitionSize = coalition.length;
        const coalitionCost = costFunction(coalition);
        const coalitionWithFarmer = [...coalition, farmer];
        const coalitionWithFarmerCost = costFunction(coalitionWithFarmer);

        // Marginal contribution
        const marginalContribution = coalitionWithFarmerCost - coalitionCost;

        // Weight: 1 / (n * C(n-1, |S|))
        // C(n-1, |S|) = (n-1)! / (|S|! * (n-1-|S|)!)
        const weight = this.calculateWeight(n, coalitionSize);

        shapleyValue += weight * marginalContribution;
      }

      shapleyValues[farmer.id] = shapleyValue;
    }

    return shapleyValues;
  }

  /**
   * Generate all possible subsets of an array
   */
  generateSubsets(arr) {
    const subsets = [[]];
    for (const item of arr) {
      const newSubsets = subsets.map(subset => [...subset, item]);
      subsets.push(...newSubsets);
    }
    return subsets;
  }

  /**
   * Calculate weight for Shapley value formula
   * Weight = 1 / (n * C(n-1, s))
   * where n = total players, s = coalition size
   */
  calculateWeight(n, s) {
    // C(n-1, s) = (n-1)! / (s! * (n-1-s)!)
    const combination = this.combination(n - 1, s);
    return 1 / (n * combination);
  }

  /**
   * Calculate combination C(n, k)
   */
  combination(n, k) {
    if (k > n || k < 0) return 0;
    if (k === 0 || k === n) return 1;

    let result = 1;
    for (let i = 0; i < k; i++) {
      result = result * (n - i) / (i + 1);
    }
    return result;
  }

  /**
   * Simplified Shapley value based on distance
   * Faster approximation for large groups
   */
  calculateShapleyValueApprox(farmers, totalCost, distances) {
    if (farmers.length === 0) return {};
    if (farmers.length === 1) {
      return { [farmers[0].id]: totalCost };
    }

    // Calculate total distance
    const totalDistance = farmers.reduce((sum, farmer) => {
      return sum + (distances[farmer.id] || 0);
    }, 0);

    if (totalDistance === 0) {
      // Equal split if no distance data
      const costPerFarmer = totalCost / farmers.length;
      const result = {};
      farmers.forEach(farmer => {
        result[farmer.id] = costPerFarmer;
      });
      return result;
    }

    // Proportional to distance (simplified Shapley approximation)
    const shapleyValues = {};
    farmers.forEach(farmer => {
      const farmerDistance = distances[farmer.id] || 0;
      shapleyValues[farmer.id] = (farmerDistance / totalDistance) * totalCost;
    });

    return shapleyValues;
  }

  /**
   * Calculate cost based on route distance
   * @param {Array} farmers - Subset of farmers
   * @param {Object} routeData - Route information with distances
   * @returns {number} Cost for this subset
   */
  calculateRouteCost(farmers, routeData) {
    if (farmers.length === 0) return 0;

    // Base cost (fixed cost per trip)
    const baseCost = routeData.baseCost || 0;

    // Distance-based cost
    const totalDistance = farmers.reduce((sum, farmer) => {
      return sum + (routeData.distances?.[farmer.id] || 0);
    }, 0);

    const distanceCost = totalDistance * (routeData.costPerKm || 10); // Default ₹10/km

    return baseCost + distanceCost;
  }

  /**
   * Fair cost split using multiple factors
   * @param {Array} farmers - Array of farmers with their data
   * @param {number} totalCost - Total transport cost
   * @param {Object} factors - Weighting factors {distance: 0.5, order: 0.3, quantity: 0.2}
   * @returns {Object} Cost per farmer
   */
  fairCostSplit(farmers, totalCost, factors = { distance: 0.5, order: 0.3, quantity: 0.2 }) {
    if (farmers.length === 0) return {};
    if (farmers.length === 1) {
      return { [farmers[0].id]: totalCost };
    }

    // Normalize factors to sum to 1
    const totalFactor = Object.values(factors).reduce((sum, val) => sum + val, 0);
    const normalizedFactors = {};
    Object.keys(factors).forEach(key => {
      normalizedFactors[key] = factors[key] / totalFactor;
    });

    // Calculate scores for each farmer
    const scores = {};
    let totalScore = 0;

    farmers.forEach((farmer, index) => {
      let score = 0;

      // Distance factor (longer distance = higher cost)
      if (normalizedFactors.distance && farmer.distance) {
        score += normalizedFactors.distance * farmer.distance;
      }

      // Order factor (earlier pickup = slightly lower cost)
      if (normalizedFactors.order) {
        score += normalizedFactors.order * (index + 1);
      }

      // Quantity factor (more grain = higher cost)
      if (normalizedFactors.quantity && farmer.quantity) {
        score += normalizedFactors.quantity * farmer.quantity;
      }

      scores[farmer.id] = score;
      totalScore += score;
    });

    // Distribute cost proportionally
    const costSplit = {};
    farmers.forEach(farmer => {
      if (totalScore > 0) {
        costSplit[farmer.id] = (scores[farmer.id] / totalScore) * totalCost;
      } else {
        costSplit[farmer.id] = totalCost / farmers.length;
      }
    });

    return costSplit;
  }
}

module.exports = new CostSplittingService();

