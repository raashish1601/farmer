/**
 * DBSCAN Clustering Service
 * Groups farmers going in the same direction using DBSCAN algorithm
 */
class ClusteringService {
  /**
   * Perform DBSCAN clustering on farmer locations
   * @param {Array} points - Array of {id, lat, lng, ...} objects
   * @param {number} eps - Maximum distance between points in same cluster (km)
   * @param {number} minPts - Minimum points to form a cluster
   * @returns {Array} Array of clusters, each containing points
   */
  dbscan(points, eps = 10, minPts = 2) {
    const clusters = [];
    const visited = new Set();
    const noise = [];

    // Calculate distance matrix (cached)
    const distances = this.calculateDistanceMatrix(points);

    for (let i = 0; i < points.length; i++) {
      if (visited.has(i)) continue;

      visited.add(i);
      const neighbors = this.regionQuery(i, points, eps, distances);

      if (neighbors.length < minPts) {
        noise.push(i);
      } else {
        const cluster = this.expandCluster(i, neighbors, points, visited, eps, minPts, distances);
        clusters.push(cluster);
      }
    }

    return {
      clusters: clusters.map(cluster => cluster.map(idx => points[idx])),
      noise: noise.map(idx => points[idx])
    };
  }

  /**
   * Expand cluster from seed point
   */
  expandCluster(seedIdx, neighbors, points, visited, eps, minPts, distances) {
    const cluster = [seedIdx];

    for (let i = 0; i < neighbors.length; i++) {
      const neighborIdx = neighbors[i];

      if (!visited.has(neighborIdx)) {
        visited.add(neighborIdx);
        const newNeighbors = this.regionQuery(neighborIdx, points, eps, distances);
        if (newNeighbors.length >= minPts) {
          neighbors.push(...newNeighbors);
        }
      }

      // Add to cluster if not already in another cluster
      if (!cluster.includes(neighborIdx)) {
        cluster.push(neighborIdx);
      }
    }

    return cluster;
  }

  /**
   * Find all points within eps distance
   */
  regionQuery(pointIdx, points, eps, distances) {
    const neighbors = [];
    for (let i = 0; i < points.length; i++) {
      if (i !== pointIdx && distances[pointIdx][i] <= eps) {
        neighbors.push(i);
      }
    }
    return neighbors;
  }

  /**
   * Calculate distance matrix for all points
   */
  calculateDistanceMatrix(points) {
    const n = points.length;
    const matrix = Array(n).fill(null).map(() => Array(n).fill(0));

    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dist = this.haversineDistance(
          points[i].lat,
          points[i].lng,
          points[j].lat,
          points[j].lng
        );
        matrix[i][j] = dist;
        matrix[j][i] = dist;
      }
    }

    return matrix;
  }

  /**
   * Haversine distance between two coordinates (km)
   */
  haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth radius in km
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

  /**
   * K-Means clustering (alternative to DBSCAN)
   */
  kmeans(points, k, maxIterations = 100) {
    if (points.length < k) {
      return { clusters: [points], centroids: [] };
    }

    // Initialize centroids randomly
    let centroids = this.initializeCentroids(points, k);
    let clusters = Array(k).fill(null).map(() => []);

    for (let iter = 0; iter < maxIterations; iter++) {
      // Assign points to nearest centroid
      clusters = Array(k).fill(null).map(() => []);
      for (const point of points) {
        let minDist = Infinity;
        let nearestCentroid = 0;
        for (let i = 0; i < k; i++) {
          const dist = this.haversineDistance(
            point.lat,
            point.lng,
            centroids[i].lat,
            centroids[i].lng
          );
          if (dist < minDist) {
            minDist = dist;
            nearestCentroid = i;
          }
        }
        clusters[nearestCentroid].push(point);
      }

      // Update centroids
      const newCentroids = clusters.map(cluster => {
        if (cluster.length === 0) return null;
        const avgLat = cluster.reduce((sum, p) => sum + p.lat, 0) / cluster.length;
        const avgLng = cluster.reduce((sum, p) => sum + p.lng, 0) / cluster.length;
        return { lat: avgLat, lng: avgLng };
      }).filter(c => c !== null);

      // Check convergence
      let converged = true;
      for (let i = 0; i < Math.min(centroids.length, newCentroids.length); i++) {
        const dist = this.haversineDistance(
          centroids[i].lat,
          centroids[i].lng,
          newCentroids[i].lat,
          newCentroids[i].lng
        );
        if (dist > 0.1) { // 100m threshold
          converged = false;
          break;
        }
      }

      if (converged) break;
      centroids = newCentroids;
    }

    return { clusters, centroids };
  }

  initializeCentroids(points, k) {
    const centroids = [];
    const used = new Set();

    for (let i = 0; i < k; i++) {
      let idx;
      do {
        idx = Math.floor(Math.random() * points.length);
      } while (used.has(idx));
      used.add(idx);
      centroids.push({ lat: points[idx].lat, lng: points[idx].lng });
    }

    return centroids;
  }
}

module.exports = new ClusteringService();

