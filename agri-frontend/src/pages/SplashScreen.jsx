import React, { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../context/LanguageContext';
import { useAuth } from '../context/AuthContext';
import '../styles/SplashScreen.css';

/**
 * Splash Screen Component
 * Landing page with language selection
 * Redirects logged-in users to their dashboard
 */
const SplashScreen = () => {
  const navigate = useNavigate();
  const { language, setLanguage, t } = useLanguage();
  const { isAuthenticated, user } = useAuth();

  /**
   * Redirect authenticated users to their dashboard
   */
  useEffect(() => {
    if (isAuthenticated && user) {
      const dashboardPath = `/${user.role}/dashboard`;
      navigate(dashboardPath);
    }
  }, [isAuthenticated, user, navigate]);

  /**
   * Handle language selection
   * @param {string} lang - Selected language code
   */
  const handleLanguageSelect = (lang) => {
    setLanguage(lang);
    setTimeout(() => {
      navigate('/login');
    }, 500);
  };

  return (
    <div className="splash-screen">
      {/* Animated Background */}
      <div className="background-pattern"></div>
      
      <div className="splash-container">
        {/* Header Section */}
        <header className="splash-header">
          <div className="logo-container">
            <div className="logo-icon">🌾</div>
            <h1 className="brand-name">Agri Connect</h1>
          </div>
          <div className="tagline-container">
            <p className="tagline-tamil">விவசாயிகளுக்கான AI தீர்வு</p>
            <p className="tagline-english">AI Solution for Farmers</p>
          </div>
        </header>

        {/* Main Content */}
        <main className="main-content">
          {/* Language Selection Card */}
          <div className="language-card">
            <h2 className="card-title">
              Select Language / மொழியைத் தேர்ந்தெடுக்கவும்
            </h2>
            
            <div className="language-options">
              {/* Tamil Option */}
              <button
                className={`lang-option ${language === 'ta' ? 'selected' : ''}`}
                onClick={() => handleLanguageSelect('ta')}
                aria-label="Select Tamil Language"
              >
                <div className="lang-icon">🇮🇳</div>
                <div className="lang-text">
                  <span className="lang-primary">தமிழ்</span>
                  <span className="lang-secondary">Tamil</span>
                </div>
                <div className="selection-indicator"></div>
              </button>

              {/* English Option */}
              <button
                className={`lang-option ${language === 'en' ? 'selected' : ''}`}
                onClick={() => handleLanguageSelect('en')}
                aria-label="Select English Language"
              >
                <div className="lang-icon">🌐</div>
                <div className="lang-text">
                  <span className="lang-primary">English</span>
                  <span className="lang-secondary">ஆங்கிலம்</span>
                </div>
                <div className="selection-indicator"></div>
              </button>
            </div>
          </div>

          {/* Features Grid */}
          <div className="features-grid">
            <div className="feature-box">
              <div className="feature-icon-wrapper">
                <span className="feature-icon">📊</span>
              </div>
              <span className="feature-label">MSP Prediction</span>
            </div>
            
            <div className="feature-box">
              <div className="feature-icon-wrapper">
                <span className="feature-icon">🌾</span>
              </div>
              <span className="feature-label">Waste Management</span>
            </div>
            
            <div className="feature-box">
              <div className="feature-icon-wrapper">
                <span className="feature-icon">🚜</span>
              </div>
              <span className="feature-label">Tractor Pooling</span>
            </div>
            
            <div className="feature-box">
              <div className="feature-icon-wrapper">
                <span className="feature-icon">👥</span>
              </div>
              <span className="feature-label">Community</span>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="splash-footer">
          <p>© 2024 Agri Connect. All rights reserved.</p>
        </footer>
      </div>
    </div>
  );
};

export default SplashScreen;
