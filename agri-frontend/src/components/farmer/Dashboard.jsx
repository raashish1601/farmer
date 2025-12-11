import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import Navbar from '../common/Navbar';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import axios from '../../api/axios';

import { 
  FaCloudSun, 
  FaChartLine, 
  FaStore, 
  FaTractor, 
  FaUsers,
  FaNewspaper,
  FaTemperatureHigh,
  FaTint
} from 'react-icons/fa';
import '../../styles/farmer/Dashboard.css';

/**
 * Farmer Dashboard Component
 * Main landing page for farmers with quick actions and weather info
 */
const Dashboard = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { t, language } = useLanguage();

  // State
  const [weather, setWeather] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentTime, setCurrentTime] = useState(new Date());

  /**
   * Fetch weather data on component mount
   */
  useEffect(() => {
    fetchWeather();
    
    // Update time every minute
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 60000);

    return () => clearInterval(timer);
  }, []);

  /**
   * Fetch weather information for user's location
   */
  const fetchWeather = async () => {
    try {
      const response = await utilsAPI.getWeather(
        null, 
        user.location.pincode
      );
      
      if (response.data.success) {
        setWeather(response.data.data);
      }
    } catch (error) {
      console.error('Error fetching weather:', error);
      //toast.error('Could not fetch weather data');
    } finally {
      setLoading(false);
    }
  };

  /**
   * Quick action handlers
   */
  const handleAction = (path) => {
    navigate(path);
  };

  /**
   * Get greeting based on time of day
   */
  const getGreeting = () => {
    const hour = currentTime.getHours();
    if (hour < 12) return language === 'ta' ? 'காலை வணக்கம்' : 'Good Morning';
    if (hour < 17) return language === 'ta' ? 'மதிய வணக்கம்' : 'Good Afternoon';
    return language === 'ta' ? 'மாலை வணக்கம்' : 'Good Evening';
  };

  return (
    <div className="dashboard-page">
      <Navbar />
      
      <div className="dashboard-container">
        {/* Welcome Section */}
        <div className="welcome-section">
          <div className="welcome-content">
            <h1 className="welcome-title">{getGreeting()}, {user.name}! 👋</h1>
            <p className="welcome-subtitle">
              {language === 'ta' 
                ? 'இன்றைய செயல்பாடுகளைத் தொடங்குவோம்' 
                : "Let's start today's activities"}
            </p>
          </div>
          <div className="location-badge">
            <FaCloudSun />
            <span>{user.location.village}, {user.location.district}</span>
          </div>
        </div>

        {/* Weather Card */}
        {loading ? (
          <div className="weather-card loading">
            <p>Loading weather data...</p>
          </div>
        ) : weather ? (
          <div className="weather-card">
            <div className="weather-header">
              <div className="weather-title">
                <FaCloudSun className="weather-icon-main" />
                <h2>{t('farmer.weather')}</h2>
              </div>
              <span className="weather-location">{weather.location}</span>
            </div>

            <div className="weather-content">
              <div className="weather-main">
                <div className="temperature">
                  <span className="temp-value">{weather.weather.temperature}</span>
                  <span className="weather-description">
                    {weather.weather.description}
                  </span>
                </div>
                <div className="weather-icon-large">
                  {weather.weather.condition === 'Clear' ? '☀️' :
                   weather.weather.condition === 'Clouds' ? '☁️' :
                   weather.weather.condition === 'Rain' ? '🌧️' : '🌤️'}
                </div>
              </div>

              <div className="weather-details">
                <div className="weather-detail-item">
                  <FaTemperatureHigh />
                  <div>
                    <span className="detail-label">Feels Like</span>
                    <span className="detail-value">{weather.weather.feelsLike}</span>
                  </div>
                </div>
                <div className="weather-detail-item">
                  <FaTint />
                  <div>
                    <span className="detail-label">Humidity</span>
                    <span className="detail-value">{weather.weather.humidity}</span>
                  </div>
                </div>
                <div className="weather-detail-item">
                  <FaCloudSun />
                  <div>
                    <span className="detail-label">Wind Speed</span>
                    <span className="detail-value">{weather.weather.windSpeed}</span>
                  </div>
                </div>
              </div>

              {/* Farming Advice */}
              {weather.farmingAdvice && weather.farmingAdvice.length > 0 && (
                <div className="farming-advice">
                  <h4>🌾 Farming Tips:</h4>
                  <ul>
                    {weather.farmingAdvice.map((advice, index) => (
                      <li key={index}>{advice}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        ) : null}

        {/* Quick Actions Grid */}
        <div className="quick-actions-section">
          <h2 className="section-title">{language === 'ta' ? 'விரைவு செயல்கள்' : 'Quick Actions'}</h2>
          
          <div className="quick-actions-grid">
            {/* MSP Tool */}
            <div 
              className="action-card msp"
              onClick={() => handleAction('/farmer/msp')}
            >
              <div className="action-icon">
                <FaChartLine />
              </div>
              <h3>{t('farmer.mspTool')}</h3>
              <p>{language === 'ta' 
                ? 'உங்கள் நெல்லின் விலையை சரிபார்க்கவும்' 
                : 'Check your rice MSP price'}
              </p>
            </div>

            {/* Marketplace */}
            <div 
              className="action-card marketplace"
              onClick={() => handleAction('/farmer/listings')}
            >
              <div className="action-icon">
                <FaStore />
              </div>
              <h3>{t('farmer.marketplace')}</h3>
              <p>{language === 'ta' 
                ? 'விவசாயக் கழிவுகளை விற்கவும்' 
                : 'Sell agricultural waste'}
              </p>
            </div>

            {/* Tractor Pooling */}
            <div 
              className="action-card pooling"
              onClick={() => handleAction('/farmer/pooling')}
            >
              <div className="action-icon">
                <FaTractor />
              </div>
              <h3>{t('farmer.pooling')}</h3>
              <p>{language === 'ta' 
                ? 'டிராக்டர் பகிர்வில் சேரவும்' 
                : 'Join tractor sharing'}
              </p>
            </div>

            {/* Community */}
            <div 
              className="action-card community"
              onClick={() => handleAction('/farmer/community')}
            >
              <div className="action-icon">
                <FaUsers />
              </div>
              <h3>{t('farmer.community')}</h3>
              <p>{language === 'ta' 
                ? 'விவசாயிகளுடன் இணைக்கவும்' 
                : 'Connect with farmers'}
              </p>
            </div>
          </div>
        </div>

        {/* News Ticker Section */}
        <div className="news-section">
          <div className="news-header">
            <FaNewspaper />
            <h3>{language === 'ta' ? 'அரசு திட்டங்கள் & செய்திகள்' : 'Government Schemes & News'}</h3>
          </div>
          <div className="news-ticker">
            <div className="news-item">
              <span className="news-badge">New</span>
              <p>PM-KISAN scheme: ₹6000 annual support to farmers</p>
            </div>
            <div className="news-item">
              <span className="news-badge">Update</span>
              <p>Crop insurance deadline extended till December 31st</p>
            </div>
            <div className="news-item">
              <span className="news-badge">Info</span>
              <p>Free soil testing camps in your district next week</p>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="stats-section">
          <div className="stat-card">
            <div className="stat-icon">📊</div>
            <div className="stat-content">
              <span className="stat-value">0</span>
              <span className="stat-label">MSP Checks</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">🌾</div>
            <div className="stat-content">
              <span className="stat-value">0</span>
              <span className="stat-label">Active Listings</span>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon">🚜</div>
            <div className="stat-content">
              <span className="stat-value">0</span>
              <span className="stat-label">Pool Bookings</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;