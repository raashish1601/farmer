/**
 * Route Similarity Service
 * Uses Dynamic Time Warping (DTW) to find similar routes
 */
class RouteSimilarityService {
  /**
   * Calculate DTW distance between two routes
   * @param {Array} route1 - Array of {lat, lng} points
   * @param {Array} route2 - Array of {lat, lng} points
   * @returns {number} DTW distance
   */
  dtwDistance(route1, route2) {
    const n = route1.length;
    const m = route2.length;

    // Create cost matrix
    const cost = Array(n + 1).fill(null).map(() => Array(m + 1).fill(Infinity));
    cost[0][0] = 0;

    // Fill cost matrix
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const distance = this.euclideanDistance(route1[i - 1], route2[j - 1]);
        cost[i][j] = distance + Math.min(
          cost[i - 1][j],     // insertion
          cost[i][j - 1],     // deletion
          cost[i - 1][j - 1]  // match
        );
      }
    }

    return cost[n][m];
  }

  /**
   * Euclidean distance between two points
   */
  euclideanDistance(point1, point2) {
    const dx = point1.lat - point2.lat;
    const dy = point1.lng - point2.lng;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Calculate route similarity score (0-1, higher = more similar)
   */
  similarityScore(route1, route2) {
    const dtwDist = this.dtwDistance(route1, route2);
    const maxDist = this.maxPossibleDistance(route1, route2);
    return Math.max(0, 1 - (dtwDist / maxDist));
  }

  /**
   * Estimate maximum possible distance between routes
   */
  maxPossibleDistance(route1, route2) {
    let maxDist = 0;
    for (const p1 of route1) {
      for (const p2 of route2) {
        const dist = this.euclideanDistance(p1, p2);
        maxDist = Math.max(maxDist, dist);
      }
    }
    return maxDist * Math.max(route1.length, route2.length);
  }

  /**
   * Find overlapping routes
   * @param {Array} routes - Array of routes to compare
   * @param {number} threshold - Similarity threshold (0-1)
   * @returns {Array} Groups of similar routes
   */
  findOverlappingRoutes(routes, threshold = 0.7) {
    const groups = [];
    const used = new Set();

    for (let i = 0; i < routes.length; i++) {
      if (used.has(i)) continue;

      const group = [i];
      used.add(i);

      for (let j = i + 1; j < routes.length; j++) {
        if (used.has(j)) continue;

        const similarity = this.similarityScore(routes[i].points, routes[j].points);
        if (similarity >= threshold) {
          group.push(j);
          used.add(j);
        }
      }

      if (group.length > 1) {
        groups.push(group.map(idx => routes[idx]));
      }
    }

    return groups;
  }

  /**
   * Simple route overlap check using bounding boxes
   */
  checkRouteOverlap(route1, route2, threshold = 0.5) {
    const bbox1 = this.getBoundingBox(route1);
    const bbox2 = this.getBoundingBox(route2);

    const overlap = this.bboxOverlap(bbox1, bbox2);
    return overlap >= threshold;
  }

  getBoundingBox(route) {
    const lats = route.map(p => p.lat);
    const lngs = route.map(p => p.lng);
    return {
      minLat: Math.min(...lats),
      maxLat: Math.max(...lats),
      minLng: Math.min(...lngs),
      maxLng: Math.max(...lngs)
    };
  }

  bboxOverlap(bbox1, bbox2) {
    const latOverlap = Math.max(0, 
      Math.min(bbox1.maxLat, bbox2.maxLat) - Math.max(bbox1.minLat, bbox2.minLat)
    );
    const lngOverlap = Math.max(0,
      Math.min(bbox1.maxLng, bbox2.maxLng) - Math.max(bbox1.minLng, bbox2.minLng)
    );

    const area1 = (bbox1.maxLat - bbox1.minLat) * (bbox1.maxLng - bbox1.minLng);
    const area2 = (bbox2.maxLat - bbox2.minLat) * (bbox2.maxLng - bbox2.minLng);
    const overlapArea = latOverlap * lngOverlap;

    return overlapArea / Math.min(area1, area2);
  }
}

module.exports = new RouteSimilarityService();

