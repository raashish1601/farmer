import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { FaPhone, FaLock, FaEye, FaEyeSlash } from 'react-icons/fa';
import '../styles/Login.css';

/**
 * Login Page Component
 * Handles user authentication for all roles
 */
const Login = () => {
  const navigate = useNavigate();
  const { login, isAuthenticated, user } = useAuth();
  const { t, language, toggleLanguage } = useLanguage();

  // Form state
  const [formData, setFormData] = useState({
    phone: '',
    password: '',
  });

  // UI state
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  /**
   * Redirect if already logged in
   */
  useEffect(() => {
    if (isAuthenticated && user) {
      const dashboardPath = `/${user.role}/dashboard`;
      navigate(dashboardPath);
    }
  }, [isAuthenticated, user, navigate]);

  /**
   * Handle input changes
   * @param {Event} e - Input change event
   */
  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  /**
   * Validate phone number
   * @returns {boolean} Is valid
   */
  const validatePhone = () => {
    const phoneRegex = /^[6-9]\d{9}$/;
    if (!phoneRegex.test(formData.phone)) {
      toast.error('Please enter a valid 10-digit phone number');
      return false;
    }
    return true;
  };

  /**
   * Handle form submission
   * @param {Event} e - Form submit event
   */
  const handleSubmit = async (e) => {
    e.preventDefault();

    // Validate inputs
    if (!formData.phone || !formData.password) {
      toast.error('Please fill in all fields');
      return;
    }

    if (!validatePhone()) {
      return;
    }

    if (formData.password.length < 6) {
      toast.error('Password must be at least 6 characters');
      return;
    }

    setLoading(true);

    try {
      // Call login function from AuthContext
      const result = await login(formData.phone, formData.password);

      if (result.success && result.user) {
        toast.success(`Welcome back, ${result.user.name}!`);
        
        // Navigate to appropriate dashboard based on role
        const dashboardPath = `/${result.user.role}/dashboard`;
        navigate(dashboardPath);
      } else {
        toast.error(result.message || 'Login failed');
      }
    } catch (error) {
      toast.error('An error occurred during login');
      console.error('Login error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-page">
      {/* Animated Background Pattern */}
      <div className="login-background"></div>

      {/* Login Container */}
      <div className="login-container">
        {/* Header with Logo and Language Toggle */}
        <div className="login-header">
          <div className="login-logo">
            <div className="logo-icon">🌾</div>
            <h1 className="app-name">Agri Connect</h1>
          </div>

          {/* Language Toggle Button */}
          <button 
            className="language-toggle-btn"
            onClick={toggleLanguage}
            type="button"
            aria-label="Toggle Language"
          >
            {language === 'ta' ? 'தமிழ்' : 'English'}
          </button>
        </div>

        {/* Login Form */}
        <form className="login-form" onSubmit={handleSubmit}>
          <div className="form-header">
            <h2 className="form-title">{t('auth.loginTitle')}</h2>
            <p className="form-subtitle">
              {language === 'ta' 
                ? 'உங்கள் கணக்கில் உள்நுழைக' 
                : 'Sign in to your account'
              }
            </p>
          </div>

          {/* Phone Number Input */}
          <div className="form-group">
            <label htmlFor="phone">{t('auth.phone')}</label>
            <div className="input-wrapper">
              <FaPhone className="input-icon" />
              <input
                type="tel"
                id="phone"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="10-digit mobile number"
                maxLength="10"
                required
              />
            </div>
          </div>

          {/* Password Input */}
          <div className="form-group">
            <label htmlFor="password">{t('auth.password')}</label>
            <div className="input-wrapper">
              <FaLock className="input-icon" />
              <input
                type={showPassword ? 'text' : 'password'}
                id="password"
                name="password"
                value={formData.password}
                onChange={handleChange}
                placeholder="Enter your password"
                required
              />
              <button
                type="button"
                className="password-toggle-icon"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <FaEyeSlash /> : <FaEye />}
              </button>
            </div>
          </div>

          {/* Submit Button */}
          <button
            type="submit"
            className="login-submit-btn"
            disabled={loading}
          >
            {loading ? 'Logging in...' : t('common.login')}
          </button>

          {/* Register Link */}
          <p className="register-link">
            {t('auth.dontHaveAccount')}{' '}
            <Link to="/register" className="link-text">
              {t('common.register')}
            </Link>
          </p>
        </form>

        {/* User Types Info */}
        <div className="user-types">
          <div className="user-type-card">
            <span className="user-type-icon">👨‍🌾</span>
            <span className="user-type-text">Farmers</span>
          </div>
          <div className="user-type-card">
            <span className="user-type-icon">🏪</span>
            <span className="user-type-text">Buyers</span>
          </div>
          <div className="user-type-card">
            <span className="user-type-icon">👑</span>
            <span className="user-type-text">Admins</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Login;
