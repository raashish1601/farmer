const axios = require('axios');
const config = require('../config/env');

/**
 * Weather service using OpenWeatherMap API
 * Checks weather conditions for transport dates
 */
class WeatherService {
  constructor() {
    this.apiKey = config.openWeatherApiKey;
    this.baseUrl = 'https://api.openweathermap.org/data/2.5';
    this.cache = new Map();
    this.cacheExpiry = 60 * 60 * 1000; // 1 hour
  }

  /**
   * Check weather for a specific date and location
   * @param {number} lat - Latitude
   * @param {number} lng - Longitude
   * @param {Date} date - Date to check weather for
   * @returns {Object} Weather data with safety recommendation
   */
  async checkWeatherForTransport(lat, lng, date) {
    if (!this.apiKey) {
      console.warn('OpenWeatherMap API key not set, returning safe default');
      return {
        safe: true,
        condition: 'unknown',
        message: 'Weather data unavailable',
        recommendation: 'proceed'
      };
    }

    const cacheKey = `${lat},${lng},${date.toISOString().split('T')[0]}`;
    const cached = this.cache.get(cacheKey);
    if (cached && Date.now() - cached.timestamp < this.cacheExpiry) {
      return cached.data;
    }

    try {
      // Check if date is today or future (within 5 days for forecast)
      const now = new Date();
      const daysDiff = Math.ceil((date - now) / (1000 * 60 * 60 * 24));

      let weatherData;
      if (daysDiff === 0) {
        // Current weather
        weatherData = await this.getCurrentWeather(lat, lng);
      } else if (daysDiff > 0 && daysDiff <= 5) {
        // Forecast
        weatherData = await this.getForecast(lat, lng, date);
      } else {
        // Too far in future, use current weather as estimate
        weatherData = await this.getCurrentWeather(lat, lng);
      }

      const result = this.analyzeWeatherSafety(weatherData);
      this.cache.set(cacheKey, { data: result, timestamp: Date.now() });
      return result;
    } catch (error) {
      console.error('Weather check error:', error.message);
      return {
        safe: true, // Default to safe if API fails
        condition: 'unknown',
        message: 'Unable to fetch weather data',
        recommendation: 'proceed'
      };
    }
  }

  /**
   * Get current weather
   */
  async getCurrentWeather(lat, lng) {
    const response = await axios.get(`${this.baseUrl}/weather`, {
      params: {
        lat,
        lon: lng,
        appid: this.apiKey,
        units: 'metric'
      },
      timeout: 5000
    });
    return response.data;
  }

  /**
   * Get weather forecast for specific date
   */
  async getForecast(lat, lng, targetDate) {
    const response = await axios.get(`${this.baseUrl}/forecast`, {
      params: {
        lat,
        lon: lng,
        appid: this.apiKey,
        units: 'metric'
      },
      timeout: 5000
    });

    // Find closest forecast to target date
    const targetTime = targetDate.getTime();
    let closestForecast = response.data.list[0];
    let minDiff = Math.abs(new Date(closestForecast.dt * 1000).getTime() - targetTime);

    for (const forecast of response.data.list) {
      const diff = Math.abs(new Date(forecast.dt * 1000).getTime() - targetTime);
      if (diff < minDiff) {
        minDiff = diff;
        closestForecast = forecast;
      }
    }

    return closestForecast;
  }

  /**
   * Analyze weather data and determine if transport is safe
   */
  analyzeWeatherSafety(weatherData) {
    const main = weatherData.weather?.[0]?.main?.toLowerCase() || '';
    const description = weatherData.weather?.[0]?.description?.toLowerCase() || '';
    const rain = weatherData.rain?.['3h'] || weatherData.rain?.['1h'] || 0; // mm
    const windSpeed = weatherData.wind?.speed || 0; // m/s
    const visibility = weatherData.visibility || 10000; // meters

    // Safety thresholds
    const HEAVY_RAIN_THRESHOLD = 10; // mm/hour
    const HIGH_WIND_THRESHOLD = 15; // m/s (54 km/h)
    const LOW_VISIBILITY_THRESHOLD = 1000; // meters

    let safe = true;
    let condition = 'clear';
    let message = 'Weather conditions are suitable for transport';
    let recommendation = 'proceed';

    // Check for heavy rain
    if (rain > HEAVY_RAIN_THRESHOLD || main === 'rain' || description.includes('heavy')) {
      safe = false;
      condition = 'rainy';
      message = `Heavy rain expected (${rain.toFixed(1)}mm). Transport not recommended.`;
      recommendation = 'postpone';
    }
    // Check for storms
    else if (main === 'thunderstorm' || description.includes('storm')) {
      safe = false;
      condition = 'stormy';
      message = 'Storm conditions detected. Transport not safe.';
      recommendation = 'postpone';
    }
    // Check for high winds
    else if (windSpeed > HIGH_WIND_THRESHOLD) {
      safe = false;
      condition = 'windy';
      message = `High wind speeds (${(windSpeed * 3.6).toFixed(1)} km/h). Transport risky.`;
      recommendation = 'postpone';
    }
    // Check for low visibility
    else if (visibility < LOW_VISIBILITY_THRESHOLD) {
      safe = false;
      condition = 'foggy';
      message = `Low visibility (${(visibility / 1000).toFixed(1)} km). Transport not recommended.`;
      recommendation = 'postpone';
    }
    // Light rain - proceed with caution
    else if (main === 'rain' || description.includes('light rain') || rain > 0) {
      safe = true;
      condition = 'light_rain';
      message = `Light rain expected (${rain.toFixed(1)}mm). Proceed with caution.`;
      recommendation = 'caution';
    }
    // Cloudy but safe
    else if (main === 'clouds') {
      safe = true;
      condition = 'cloudy';
      message = 'Cloudy conditions. Transport is safe.';
      recommendation = 'proceed';
    }

    return {
      safe,
      condition,
      message,
      recommendation,
      details: {
        rain: rain.toFixed(1),
        windSpeed: (windSpeed * 3.6).toFixed(1), // Convert to km/h
        visibility: (visibility / 1000).toFixed(1), // Convert to km
        temperature: weatherData.main?.temp?.toFixed(1) || 'N/A'
      }
    };
  }
}

module.exports = new WeatherService();

