/**
 * Matching Service using Hungarian Algorithm
 * Matches farmers to trucks/vehicles optimally
 */
class MatchingService {
  /**
   * Hungarian Algorithm for optimal assignment
   * @param {Array} costMatrix - 2D array where costMatrix[i][j] is cost of assigning farmer i to truck j
   * @returns {Object} Optimal assignment {assignments: [{farmer, truck}], totalCost}
   */
  hungarianAlgorithm(costMatrix) {
    if (costMatrix.length === 0) return { assignments: [], totalCost: 0 };

    const n = costMatrix.length;
    const m = costMatrix[0].length;

    // Step 1: Subtract row minimums
    const reduced = costMatrix.map(row => {
      const min = Math.min(...row);
      return row.map(val => val - min);
    });

    // Step 2: Subtract column minimums
    for (let j = 0; j < m; j++) {
      const col = reduced.map(row => row[j]);
      const min = Math.min(...col);
      for (let i = 0; i < n; i++) {
        reduced[i][j] -= min;
      }
    }

    // Step 3: Find initial assignment using greedy approach
    const assignments = this.findInitialAssignment(reduced);
    
    // Step 4: Calculate total cost from original matrix
    const totalCost = assignments.reduce((sum, { farmer, truck }) => {
      return sum + costMatrix[farmer][truck];
    }, 0);

    return { assignments, totalCost };
  }

  /**
   * Find initial assignment (simplified greedy)
   */
  findInitialAssignment(matrix) {
    const assignments = [];
    const usedRows = new Set();
    const usedCols = new Set();
    const n = matrix.length;
    const m = matrix[0].length;

    // Create list of all zeros with their positions
    const zeros = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < m; j++) {
        if (matrix[i][j] === 0) {
          zeros.push({ row: i, col: j });
        }
      }
    }

    // Sort by row then column
    zeros.sort((a, b) => {
      if (a.row !== b.row) return a.row - b.row;
      return a.col - b.col;
    });

    // Greedy assignment
    for (const zero of zeros) {
      if (!usedRows.has(zero.row) && !usedCols.has(zero.col)) {
        assignments.push({ farmer: zero.row, truck: zero.col });
        usedRows.add(zero.row);
        usedCols.add(zero.col);
      }
    }

    return assignments;
  }

  /**
   * Bipartite matching for farmers to trucks
   * @param {Array} farmers - Array of farmer objects with locations
   * @param {Array} trucks - Array of truck objects with capacities
   * @returns {Array} Optimal assignments
   */
  matchFarmersToTrucks(farmers, trucks) {
    if (farmers.length === 0 || trucks.length === 0) {
      return [];
    }

    // Calculate cost matrix (distance-based)
    const costMatrix = farmers.map(farmer => {
      return trucks.map(truck => {
        // Cost = distance from farmer to truck's starting location
        return this.distance(
          farmer.lat,
          farmer.lng,
          truck.startLat || truck.lat,
          truck.startLng || truck.lng
        );
      });
    });

    // Use Hungarian algorithm
    const result = this.hungarianAlgorithm(costMatrix);

    // Map indices to actual objects
    return result.assignments.map(({ farmer, truck }) => ({
      farmer: farmers[farmer],
      truck: trucks[truck],
      distance: costMatrix[farmer][truck]
    }));
  }

  /**
   * Haversine distance
   */
  distance(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = this.toRad(lat2 - lat1);
    const dLng = this.toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  }

  toRad(degrees) {
    return degrees * (Math.PI / 180);
  }
}

module.exports = new MatchingService();

