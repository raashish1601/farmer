const axios = require('axios');

/**
 * Geocoding service using free OpenStreetMap Nominatim API
 * Converts addresses/pincodes to coordinates
 */
class GeocodingService {
  constructor() {
    this.baseUrl = 'https://nominatim.openstreetmap.org';
    this.rateLimitDelay = 1000; // 1 second delay between requests (free tier limit)
    this.cache = new Map(); // Simple in-memory cache
  }

  /**
   * Get coordinates from pincode (India)
   * Uses pincode lookup service
   */
  async getCoordinatesFromPincode(pincode) {
    if (this.cache.has(pincode)) {
      return this.cache.get(pincode);
    }

    try {
      // Use Indian pincode API (free)
      const response = await axios.get(`https://api.postalpincode.in/pincode/${pincode}`, {
        timeout: 5000
      });

      if (response.data && response.data[0] && response.data[0].PostOffice) {
        const postOffice = response.data[0].PostOffice[0];
        const location = `${postOffice.District}, ${postOffice.State}, India`;
        
        // Now geocode the location
        const coords = await this.geocode(location);
        this.cache.set(pincode, coords);
        return coords;
      }

      // Fallback: Use OpenStreetMap directly with pincode
      return await this.geocode(`${pincode}, India`);
    } catch (error) {
      console.error('Geocoding error:', error.message);
      // Return approximate center of India as fallback
      return { lat: 20.5937, lng: 78.9629, address: 'India (approximate)' };
    }
  }

  /**
   * Geocode an address using OpenStreetMap Nominatim
   */
  async geocode(address) {
    if (this.cache.has(address)) {
      return this.cache.get(address);
    }

    try {
      await this.delay(this.rateLimitDelay);

      const response = await axios.get(`${this.baseUrl}/search`, {
        params: {
          q: address,
          format: 'json',
          limit: 1,
          addressdetails: 1
        },
        headers: {
          'User-Agent': 'AgriConnect/1.0' // Required by Nominatim
        },
        timeout: 5000
      });

      if (response.data && response.data.length > 0) {
        const result = response.data[0];
        const coords = {
          lat: parseFloat(result.lat),
          lng: parseFloat(result.lon),
          address: result.display_name
        };
        this.cache.set(address, coords);
        return coords;
      }

      throw new Error('No results found');
    } catch (error) {
      console.error('Geocoding error:', error.message);
      throw error;
    }
  }

  /**
   * Reverse geocode: Get address from coordinates
   */
  async reverseGeocode(lat, lng) {
    const key = `${lat},${lng}`;
    if (this.cache.has(key)) {
      return this.cache.get(key);
    }

    try {
      await this.delay(this.rateLimitDelay);

      const response = await axios.get(`${this.baseUrl}/reverse`, {
        params: {
          lat,
          lon: lng,
          format: 'json',
          addressdetails: 1
        },
        headers: {
          'User-Agent': 'AgriConnect/1.0'
        },
        timeout: 5000
      });

      if (response.data) {
        const address = response.data.display_name || 'Unknown location';
        this.cache.set(key, address);
        return address;
      }
    } catch (error) {
      console.error('Reverse geocoding error:', error.message);
      return 'Unknown location';
    }
  }

  /**
   * Calculate distance between two coordinates (Haversine formula)
   */
  calculateDistance(lat1, lng1, lat2, lng2) {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLng = this.toRad(lng2 - lng1);
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) * Math.cos(this.toRad(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c; // Distance in km
  }

  toRad(degrees) {
    return degrees * (Math.PI / 180);
  }

  delay(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

module.exports = new GeocodingService();

