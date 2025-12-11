import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import Navbar from '../common/Navbar';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import axios from '../../api/axios';
import { 
  FaPlus, 
  FaTractor, 
  FaMapMarkerAlt, 
  FaCalendar,
  FaUsers,
  FaRupeeSign,
  FaTimes,
  FaCheckCircle,
  FaRoute,
  FaCloudRain,
  FaSun,
  FaExclamationTriangle,
  FaCheck,
  FaInfoCircle,
  FaEye,
  FaMap,
  FaCalculator,
  FaUsersCog,
  FaRoute as FaRouteIcon,
  FaTimesCircle
} from 'react-icons/fa';
import '../../styles/farmer/TractorPooling.css';

const TractorPooling = () => {
  const { language } = useLanguage();
  const { user } = useAuth();
  const [pools, setPools] = useState([]);
  const [myPools, setMyPools] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [selectedPool, setSelectedPool] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [routeDetails, setRouteDetails] = useState(null);
  const [suggestedPools, setSuggestedPools] = useState([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [bestMatch, setBestMatch] = useState(null);
  const [formData, setFormData] = useState({
    date: '',
    from: '',
    to: '',
    fromPincode: '',
    capacity: 4,
    estimatedCost: '',
    notes: ''
  });

  useEffect(() => {
    fetchPools();
    fetchMyPools();
  }, []);

  // Fetch nearby pools
  const fetchPools = async () => {
    try {
      const response = await axios.get('/pooling/nearby', {
        params: { pincode: user?.location?.pincode }
      });
      if (response.data.success) {
        setPools(response.data.data || []); // Backend returns data, not pools
      }
    } catch (error) {
      console.error('Fetch pools error:', error);
      toast.error('Failed to load tractor pools');
    } finally {
      setLoading(false);
    }
  };

  // Fetch user's pools
  const fetchMyPools = async () => {
    try {
      const response = await axios.get('/pooling/my-pools');
      if (response.data.success) {
        // Backend returns { created: [], joined: [] }
        const allMyPools = [
          ...(response.data.data.created || []),
          ...(response.data.data.joined || [])
        ];
        setMyPools(allMyPools);
      }
    } catch (error) {
      console.error('Fetch my pools error:', error);
    }
  };

  // Fetch suggested pools based on route
  const fetchSuggestedPools = async () => {
    if (!formData.date || !formData.to || !formData.fromPincode) {
      return;
    }

    try {
      const response = await axios.get('/pooling/suggestions', {
        params: {
          fromPincode: formData.fromPincode,
          to: formData.to,
          date: formData.date
        }
      });

      if (response.data.success) {
        setSuggestedPools(response.data.data.suggestions || []);
        setShowSuggestions(true);
      }
    } catch (error) {
      console.error('Error fetching suggestions:', error);
    }
  };

  // Find best match for farmer
  const findBestMatch = async () => {
    if (!formData.date || !formData.to || !formData.fromPincode) {
      toast.warning('Please fill in date, destination, and pincode first');
      return;
    }

    try {
      const response = await axios.post('/pooling/match', {
        fromPincode: formData.fromPincode,
        to: formData.to,
        date: formData.date
      });

      if (response.data.success && response.data.data) {
        setBestMatch(response.data.data);
        toast.success(`Found best match! Match score: ${(response.data.data.matchScore * 100).toFixed(0)}%`);
      } else {
        toast.info('No suitable pools found. You can create a new one!');
      }
    } catch (error) {
      console.error('Error finding match:', error);
      toast.error('Failed to find match');
    }
  };

  // Create new pool
  const handleCreatePool = async (e) => {
    e.preventDefault();
    
    // Build request body to match backend expectations
    const requestBody = {
      date: formData.date,
      route: {
        from: formData.from,
        to: formData.to,
        fromPincode: formData.fromPincode
      },
      capacity: Number(formData.capacity),
      estimatedCost: Number(formData.estimatedCost),
      notes: formData.notes || ''
    };

    try {
      const response = await axios.post('/pooling/create', requestBody);
      
      if (response.data.success) {
        toast.success('Tractor pool created successfully!');
        setShowCreateForm(false);
        setFormData({
          date: '',
          from: '',
          to: '',
          fromPincode: '',
          capacity: 4,
          estimatedCost: '',
          notes: ''
        });
        setSuggestedPools([]);
        setShowSuggestions(false);
        setBestMatch(null);
        fetchPools();
        fetchMyPools();
      }
    } catch (error) {
      console.error('Create pool error:', error);
      toast.error(error.response?.data?.message || 'Failed to create pool');
    }
  };

  // Join a pool
  const handleJoinPool = async (poolId) => {
    try {
      const response = await axios.post(`/pooling/join/${poolId}`);
      
      if (response.data.success) {
        toast.success('Successfully joined the pool!');
        fetchPools();
        fetchMyPools();
      }
    } catch (error) {
      console.error('Join pool error:', error);
      toast.error(error.response?.data?.message || 'Failed to join pool');
    }
  };

  // Leave a pool
  const handleLeavePool = async (poolId) => {
    if (!window.confirm('Are you sure you want to leave this pool?')) return;

    try {
      await axios.delete(`/pooling/leave/${poolId}`);
      toast.success('Left the pool successfully');
      fetchPools();
      fetchMyPools();
    } catch (error) {
      console.error('Leave pool error:', error);
      toast.error('Failed to leave pool');
    }
  };

  // Get status color
  const getStatusColor = (status) => {
    switch (status) {
      case 'Open': return '#4CAF50';
      case 'Full': return '#FF9800';
      case 'Completed': return '#2196F3';
      case 'Cancelled': return '#F44336';
      default: return '#666';
    }
  };

  // Check if user is in pool
  const isUserInPool = (pool) => {
    if (!pool || !user) return false;
    return pool.creatorId?._id === user.id || 
           pool.joinedFarmers?.some(f => f.farmerId?._id === user.id);
  };

  // Get weather icon and color
  const getWeatherDisplay = (weather) => {
    if (!weather) return null;
    
    const isSafe = weather.safe;
    const condition = weather.condition;
    
    if (!isSafe) {
      return {
        icon: <FaCloudRain />,
        color: '#F44336',
        message: weather.message || 'Weather conditions not suitable'
      };
    } else if (condition === 'light_rain') {
      return {
        icon: <FaCloudRain />,
        color: '#FF9800',
        message: weather.message || 'Light rain expected'
      };
    } else {
      return {
        icon: <FaSun />,
        color: '#4CAF50',
        message: weather.message || 'Weather conditions are good'
      };
    }
  };

  // Fetch detailed route information
  const fetchRouteDetails = async (poolId) => {
    try {
      const response = await axios.get(`/pooling/route/${poolId}`);
      if (response.data.success) {
        setRouteDetails(response.data.data);
        setShowDetailsModal(true);
      }
    } catch (error) {
      console.error('Error fetching route details:', error);
      toast.error('Failed to load route details');
    }
  };

  // Handle view details
  const handleViewDetails = (pool) => {
    setSelectedPool(pool);
    if (pool.optimizedRoute && pool.optimizedRoute.waypoints?.length > 0) {
      setRouteDetails({
        route: pool.optimizedRoute,
        costDistribution: pool.costDistribution,
        weather: pool.weatherCheck
      });
      setShowDetailsModal(true);
    } else {
      fetchRouteDetails(pool._id);
    }
  };

  if (loading) {
    return (
      <div className="tractor-pooling-page">
        <Navbar />
        <div className="loading-container">
          <div className="spinner"></div>
          <p>Loading tractor pools...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="tractor-pooling-page">
      <Navbar />
      
      <div className="pooling-container">
        {/* Header */}
        <div className="pooling-header">
          <div className="header-content">
            <h1>
              <FaTractor className="header-icon" />
              {language === 'ta' ? 'டிராக்டர் பகிர்வு' : 'Tractor Pooling'}
            </h1>
            <p>
              {language === 'ta' 
                ? 'மற்ற விவசாயிகளுடன் டிராக்டர் பயணச்செலவைப் பகிர்ந்து கொள்ளுங்கள்' 
                : 'Share tractor ride costs with other farmers'}
            </p>
          </div>
          <button 
            className="btn-create"
            onClick={() => setShowCreateForm(!showCreateForm)}
          >
            <FaPlus />
            {language === 'ta' ? 'புதிய பூல்' : 'Create Pool'}
          </button>
        </div>

        {/* Create Pool Form */}
        {showCreateForm && (
          <div>
            <form className="create-pool-form" onSubmit={handleCreatePool}>
              <h3>{language === 'ta' ? 'புதிய டிராக்டர் பூல் உருவாக்கு' : 'Create New Tractor Pool'}</h3>
              
              {/* Find Match Button */}
              <div style={{ 
                marginBottom: '20px', 
                padding: '16px', 
                background: '#E3F2FD', 
                borderRadius: '12px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center'
              }}>
                <div>
                  <h4 style={{ margin: '0 0 8px 0', color: '#1976D2' }}>
                    {language === 'ta' ? '🎯 ஒத்த பூல்களைக் கண்டறியவும்' : '🎯 Find Similar Pools'}
                  </h4>
                  <p style={{ margin: 0, fontSize: '14px', color: '#666' }}>
                    {language === 'ta' 
                      ? 'உங்கள் பாதைக்கு ஒத்த திசையில் செல்லும் பூல்களைக் கண்டறியவும்'
                      : 'Find pools going in similar direction using CIR (Clustering, Route Similarity)'}
                  </p>
                </div>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={findBestMatch}
                    style={{
                      padding: '12px 24px',
                      background: 'linear-gradient(135deg, #4CAF50 0%, #388E3C 100%)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '10px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    {language === 'ta' ? 'சிறந்த பொருத்தத்தைக் கண்டறி' : 'Find Best Match'}
                  </button>
                  <button
                    type="button"
                    onClick={fetchSuggestedPools}
                    style={{
                      padding: '12px 24px',
                      background: 'linear-gradient(135deg, #2196F3 0%, #1976D2 100%)',
                      color: 'white',
                      border: 'none',
                      borderRadius: '10px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      fontSize: '14px'
                    }}
                  >
                    {language === 'ta' ? 'அனைத்து பரிந்துரைகளையும் காண்க' : 'View All Suggestions'}
                  </button>
                </div>
              </div>

              {/* Best Match Display */}
              {bestMatch && bestMatch.recommendedPool && (
                <div style={{
                  marginBottom: '20px',
                  padding: '16px',
                  background: 'linear-gradient(135deg, #FFF3E0 0%, #FFE0B2 100%)',
                  borderRadius: '12px',
                  border: '2px solid #FF9800'
                }}>
                  <h4 style={{ margin: '0 0 12px 0', color: '#E65100', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FaCheckCircle /> {language === 'ta' ? 'சிறந்த பொருத்தம் (Hungarian Algorithm)' : 'Best Match (Hungarian Algorithm)'}
                  </h4>
                  <p style={{ margin: '0 0 12px 0', fontSize: '14px' }}>
                    <strong>Match Score:</strong> {(bestMatch.matchScore * 100).toFixed(0)}%
                  </p>
                  <div style={{ 
                    padding: '12px', 
                    background: 'white', 
                    borderRadius: '8px',
                    marginBottom: '12px'
                  }}>
                    <p style={{ margin: '4px 0' }}>
                      <strong>Route:</strong> {bestMatch.recommendedPool.route?.from} → {bestMatch.recommendedPool.route?.to}
                    </p>
                    <p style={{ margin: '4px 0' }}>
                      <strong>Date:</strong> {new Date(bestMatch.recommendedPool.date).toLocaleDateString()}
                    </p>
                    <p style={{ margin: '4px 0' }}>
                      <strong>Participants:</strong> {(bestMatch.recommendedPool.joinedFarmers?.length || 0) + 1}/{bestMatch.recommendedPool.capacity}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleJoinPool(bestMatch.recommendedPool._id)}
                    style={{
                      padding: '10px 20px',
                      background: '#4CAF50',
                      color: 'white',
                      border: 'none',
                      borderRadius: '8px',
                      fontWeight: '600',
                      cursor: 'pointer'
                    }}
                  >
                    {language === 'ta' ? 'இந்த பூலில் சேர்' : 'Join This Pool'}
                  </button>
                </div>
              )}

              {/* Suggested Pools Display */}
              {showSuggestions && suggestedPools.length > 0 && (
                <div style={{
                  marginBottom: '20px',
                  padding: '16px',
                  background: '#F3E5F5',
                  borderRadius: '12px',
                  border: '2px solid #9C27B0'
                }}>
                  <h4 style={{ margin: '0 0 12px 0', color: '#7B1FA2', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <FaUsersCog /> {language === 'ta' ? 'பரிந்துரைக்கப்பட்ட பூல்கள் (DBSCAN Clustering + DTW)' : 'Suggested Pools (DBSCAN Clustering + DTW)'}
                  </h4>
                  <p style={{ margin: '0 0 12px 0', fontSize: '14px', color: '#666' }}>
                    {language === 'ta' 
                      ? 'உங்கள் பாதைக்கு ஒத்த திசையில் செல்லும் பூல்கள்'
                      : 'Pools going in similar direction based on route similarity analysis'}
                  </p>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', maxHeight: '300px', overflowY: 'auto' }}>
                    {suggestedPools.map((suggestion, index) => (
                      <div key={index} style={{
                        padding: '12px',
                        background: 'white',
                        borderRadius: '8px',
                        border: '1px solid #CE93D8'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', marginBottom: '8px' }}>
                          <div style={{ flex: 1 }}>
                            <p style={{ margin: '4px 0', fontWeight: '600' }}>
                              {suggestion.pool.route?.from} → {suggestion.pool.route?.to}
                            </p>
                            <p style={{ margin: '4px 0', fontSize: '12px', color: '#666' }}>
                              {suggestion.matchReason} • Similarity: {(suggestion.similarityScore * 100).toFixed(0)}%
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleJoinPool(suggestion.pool._id)}
                            style={{
                              padding: '6px 12px',
                              background: '#9C27B0',
                              color: 'white',
                              border: 'none',
                              borderRadius: '6px',
                              fontSize: '12px',
                              fontWeight: '600',
                              cursor: 'pointer'
                            }}
                          >
                            {language === 'ta' ? 'சேர்' : 'Join'}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            
            <div className="form-grid">
              <div className="form-group">
                <label>{language === 'ta' ? 'தேதி' : 'Date'}</label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({...formData, date: e.target.value})}
                  min={new Date().toISOString().split('T')[0]}
                  required
                />
              </div>

              <div className="form-group">
                <label>{language === 'ta' ? 'எங்கிருந்து' : 'From'}</label>
                <input
                  type="text"
                  placeholder="Starting location"
                  value={formData.from}
                  onChange={(e) => setFormData({...formData, from: e.target.value})}
                  required
                />
              </div>

              <div className="form-group">
                <label>{language === 'ta' ? 'எங்கே' : 'To'}</label>
                <input
                  type="text"
                  placeholder="Destination (e.g., Thanjavur Mandi)"
                  value={formData.to}
                  onChange={(e) => setFormData({...formData, to: e.target.value})}
                  required
                />
              </div>

              <div className="form-group">
                <label>{language === 'ta' ? 'அஞ்சல் குறியீடு' : 'Pincode'}</label>
                <input
                  type="text"
                  placeholder="Starting pincode"
                  value={formData.fromPincode}
                  onChange={(e) => setFormData({...formData, fromPincode: e.target.value})}
                  maxLength="6"
                  pattern="[0-9]{6}"
                  required
                />
              </div>

              <div className="form-group">
                <label>{language === 'ta' ? 'அதிகபட்ச விவசாயிகள்' : 'Max Farmers'}</label>
                <input
                  type="number"
                  value={formData.capacity}
                  onChange={(e) => setFormData({...formData, capacity: e.target.value})}
                  min="2"
                  max="6"
                  required
                />
              </div>

              <div className="form-group">
                <label>{language === 'ta' ? 'மொத்த செலவு (₹)' : 'Total Cost (₹)'}</label>
                <input
                  type="number"
                  placeholder="Estimated trip cost"
                  value={formData.estimatedCost}
                  onChange={(e) => setFormData({...formData, estimatedCost: e.target.value})}
                  required
                />
              </div>

              <div className="form-group full-width">
                <label>{language === 'ta' ? 'குறிப்புகள்' : 'Notes (Optional)'}</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({...formData, notes: e.target.value})}
                  rows="2"
                  maxLength="300"
                  placeholder="Any additional information..."
                />
              </div>
            </div>

            <div className="form-actions">
              <button type="submit" className="btn-submit">
                {language === 'ta' ? 'உருவாக்கு' : 'Create Pool'}
              </button>
              <button 
                type="button" 
                className="btn-cancel"
                onClick={() => setShowCreateForm(false)}
              >
                {language === 'ta' ? 'ரத்து' : 'Cancel'}
              </button>
            </div>
          </form>
          </div>
        )}

        {/* My Pools Section */}
        {myPools.length > 0 && (
          <div className="my-pools-section">
            <h2>{language === 'ta' ? 'என் பூல்கள்' : 'My Pools'}</h2>
            <div className="pools-grid">
              {myPools.map((pool) => (
                <PoolCard 
                  key={pool._id} 
                  pool={pool} 
                  language={language}
                  isUserInPool={true}
                  onLeave={handleLeavePool}
                  getStatusColor={getStatusColor}
                  getWeatherDisplay={getWeatherDisplay}
                  user={user}
                  handleViewDetails={handleViewDetails}
                />
              ))}
            </div>
          </div>
        )}

        {/* Available Pools */}
        <div className="available-pools-section">
          <h2>{language === 'ta' ? 'கிடைக்கும் பூல்கள்' : 'Available Pools'}</h2>
          
          {pools.length === 0 ? (
            <div className="empty-state">
              <FaTractor className="empty-icon" />
              <p>{language === 'ta' ? 'தற்போது பூல்கள் இல்லை' : 'No pools available right now'}</p>
              <button 
                className="btn-primary"
                onClick={() => setShowCreateForm(true)}
              >
                {language === 'ta' ? 'முதல் பூலை உருவாக்கு' : 'Create First Pool'}
              </button>
            </div>
          ) : (
            <div className="pools-grid">
              {pools.map((pool) => (
                <PoolCard 
                  key={pool._id} 
                  pool={pool} 
                  language={language}
                  isUserInPool={isUserInPool(pool)}
                  onJoin={handleJoinPool}
                  onLeave={handleLeavePool}
                  getStatusColor={getStatusColor}
                  getWeatherDisplay={getWeatherDisplay}
                  user={user}
                />
              ))}
            </div>
          )}
        </div>

        {/* Details Modal */}
        {showDetailsModal && selectedPool && (
          <DetailsModal
            pool={selectedPool}
            routeDetails={routeDetails}
            language={language}
            onClose={() => {
              setShowDetailsModal(false);
              setSelectedPool(null);
              setRouteDetails(null);
            }}
          />
        )}
      </div>
    </div>
  );
};

// Pool Card Component
const PoolCard = ({ pool, language, isUserInPool, onJoin, onLeave, getStatusColor, getWeatherDisplay, user, handleViewDetails }) => {
  const totalParticipants = (pool.joinedFarmers?.length || 0) + 1; // +1 for creator
  const spotsLeft = pool.capacity - totalParticipants;
  const weatherDisplay = getWeatherDisplay(pool.weatherCheck);

  return (
    <div className="pool-card">
      <div 
        className="status-badge"
        style={{ background: getStatusColor(pool.status) }}
      >
        {pool.status}
      </div>

      {/* Weather Alert */}
      {weatherDisplay && (
        <div 
          className="weather-alert"
          style={{ 
            background: weatherDisplay.color + '20',
            borderLeft: `3px solid ${weatherDisplay.color}`,
            padding: '8px',
            marginBottom: '10px',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '0.9em'
          }}
        >
          <span style={{ color: weatherDisplay.color, fontSize: '1.2em' }}>
            {weatherDisplay.icon}
          </span>
          <span style={{ color: weatherDisplay.color }}>
            {weatherDisplay.message}
          </span>
        </div>
      )}

      <div className="pool-header">
        <h3>
          <FaMapMarkerAlt />
          {pool.route?.from} → {pool.route?.to}
        </h3>
      </div>

      <div className="pool-details">
        <div className="detail-row">
          <FaCalendar className="icon" />
          <span>{new Date(pool.date).toLocaleDateString()}</span>
        </div>

        <div className="detail-row">
          <FaUsers className="icon" />
          <span>
            {totalParticipants}/{pool.capacity} {language === 'ta' ? 'விவசாயிகள்' : 'farmers'}
          </span>
        </div>

        <div className="detail-row cost-row">
          <FaRupeeSign className="icon" />
          <div className="cost-breakdown">
            <span className="cost-per-person">
              {pool.costDistribution && user && pool.costDistribution[user.id] 
                ? `₹${Number(pool.costDistribution[user.id]).toFixed(2)} (Fair Share)`
                : `₹${pool.costPerFarmer?.toFixed(2) || 0}/person`
              }
            </span>
            <span className="total-cost">Total: ₹{pool.estimatedCost}</span>
          </div>
        </div>

        {/* Optimized Route Info */}
        {pool.optimizedRoute && pool.optimizedRoute.waypoints?.length > 0 && (
          <div className="detail-row route-info" style={{ 
            marginTop: '10px', 
            padding: '8px',
            background: '#f5f5f5',
            borderRadius: '4px'
          }}>
            <FaRoute className="icon" style={{ color: '#2196F3' }} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>
                Optimized Route
              </div>
              <div style={{ fontSize: '0.85em', color: '#666' }}>
                Distance: {pool.optimizedRoute.totalDistance?.toFixed(1) || 0} km
                {pool.optimizedRoute.estimatedTime && (
                  <span> • Est. Time: {Math.ceil(pool.optimizedRoute.estimatedTime)} min</span>
                )}
              </div>
              <div style={{ fontSize: '0.8em', color: '#999', marginTop: '4px' }}>
                {pool.optimizedRoute.waypoints.length} pickup points
              </div>
            </div>
          </div>
        )}

        {pool.notes && (
          <p className="pool-notes">📝 {pool.notes}</p>
        )}
      </div>

      <div className="pool-footer">
        {pool.status === 'Open' && !isUserInPool && spotsLeft > 0 && (
          <button 
            className="btn-join"
            onClick={() => onJoin(pool._id)}
          >
            <FaCheckCircle />
            {language === 'ta' ? 'சேர்' : 'Join Pool'}
          </button>
        )}

        {isUserInPool && pool.status !== 'Completed' && (
          <button 
            className="btn-leave"
            onClick={() => onLeave(pool._id)}
          >
            <FaTimes />
            {language === 'ta' ? 'வெளியேறு' : 'Leave Pool'}
          </button>
        )}

        {pool.status === 'Full' && (
          <div className="full-badge">
            {language === 'ta' ? 'முழுமையானது' : 'Pool Full'}
          </div>
        )}

        {spotsLeft > 0 && spotsLeft <= 2 && pool.status === 'Open' && (
          <span className="spots-warning">
            ⚠️ Only {spotsLeft} {language === 'ta' ? 'இடங்கள் உள்ளன' : 'spots left'}
          </span>
        )}

        {/* View Details Button */}
        {handleViewDetails && (
          <button 
            className="btn-view-details"
            onClick={() => handleViewDetails(pool)}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            padding: '12px',
            background: 'linear-gradient(135deg, #4A90B8 0%, #2C5F7F 100%)',
            color: 'white',
            border: 'none',
            borderRadius: '10px',
            fontSize: '14px',
            fontWeight: '600',
            cursor: 'pointer',
            transition: 'all 0.3s',
            marginTop: '8px'
          }}
        >
            <FaEye />
            {language === 'ta' ? 'விவரங்களைக் காண்க' : 'View Optimization Details'}
          </button>
        )}
      </div>
    </div>
  );
};

// Details Modal Component
const DetailsModal = ({ pool, routeDetails, language, onClose }) => {
  if (!pool || !routeDetails) return null;

  return (
    <div 
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0, 0, 0, 0.7)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
        padding: '20px'
      }}
      onClick={onClose}
    >
      <div 
        style={{
          background: 'white',
          borderRadius: '20px',
          maxWidth: '800px',
          width: '100%',
          maxHeight: '90vh',
          overflow: 'auto',
          padding: '30px',
          position: 'relative',
          boxShadow: '0 10px 40px rgba(0,0,0,0.3)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          style={{
            position: 'absolute',
            top: '20px',
            right: '20px',
            background: 'none',
            border: 'none',
            fontSize: '24px',
            cursor: 'pointer',
            color: '#666'
          }}
        >
          <FaTimesCircle />
        </button>

        <h2 style={{ marginBottom: '20px', color: '#2C5F7F', display: 'flex', alignItems: 'center', gap: '10px' }}>
          <FaInfoCircle />
          {language === 'ta' ? 'மேம்படுத்தல் விவரங்கள்' : 'Optimization Details'}
        </h2>

        {/* Weather Section */}
        {routeDetails.weather && (
          <div style={{
            marginBottom: '20px',
            padding: '16px',
            background: routeDetails.weather.safe ? '#E8F5E9' : '#FFEBEE',
            borderRadius: '12px',
            border: `2px solid ${routeDetails.weather.safe ? '#4CAF50' : '#F44336'}`
          }}>
            <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FaCloudRain style={{ color: routeDetails.weather.safe ? '#4CAF50' : '#F44336' }} />
              {language === 'ta' ? 'வானிலை சோதனை' : 'Weather Check'}
            </h3>
            <p style={{ margin: '8px 0', fontWeight: '600' }}>{routeDetails.weather.message}</p>
            {routeDetails.weather.details && (
              <div style={{ marginTop: '12px', fontSize: '14px', color: '#666' }}>
                <div>🌧️ Rain: {routeDetails.weather.details.rain}mm</div>
                <div>💨 Wind: {routeDetails.weather.details.windSpeed} km/h</div>
                <div>👁️ Visibility: {routeDetails.weather.details.visibility} km</div>
                <div>🌡️ Temperature: {routeDetails.weather.details.temperature}°C</div>
              </div>
            )}
            <div style={{ 
              marginTop: '12px', 
              padding: '8px', 
              background: 'white', 
              borderRadius: '8px',
              fontWeight: '600',
              color: routeDetails.weather.safe ? '#4CAF50' : '#F44336'
            }}>
              Recommendation: {routeDetails.weather.recommendation?.toUpperCase() || 'PROCEED'}
            </div>
          </div>
        )}

        {/* Optimized Route Section */}
        {routeDetails.route && routeDetails.route.waypoints?.length > 0 && (
          <div style={{
            marginBottom: '20px',
            padding: '16px',
            background: '#E3F2FD',
            borderRadius: '12px',
            border: '2px solid #2196F3'
          }}>
            <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: '#1976D2' }}>
              <FaRouteIcon />
              {language === 'ta' ? 'மேம்படுத்தப்பட்ட பாதை' : 'Optimized Route (VRP)'}
            </h3>
            <div style={{ marginBottom: '12px', fontSize: '16px', fontWeight: '600' }}>
              📍 Total Distance: {routeDetails.route.totalDistance?.toFixed(2) || 0} km
              {routeDetails.route.estimatedTime && (
                <span style={{ marginLeft: '16px' }}>
                  ⏱️ Estimated Time: {Math.ceil(routeDetails.route.estimatedTime)} minutes
                </span>
              )}
            </div>
            <div style={{ marginTop: '16px' }}>
              <h4 style={{ marginBottom: '10px', fontSize: '14px', fontWeight: '600', color: '#666' }}>
                {language === 'ta' ? 'பிக்அப் வரிசை' : 'Pickup Order:'}
              </h4>
              <ol style={{ paddingLeft: '20px' }}>
                {routeDetails.route.waypoints.map((waypoint, index) => (
                  <li key={index} style={{ marginBottom: '8px', padding: '8px', background: 'white', borderRadius: '6px' }}>
                    <strong>Stop {index + 1}:</strong> 
                    {waypoint.farmerId ? ` Farmer ${waypoint.farmerId.toString().slice(-4)}` : ' Location'}
                    {waypoint.distance > 0 && (
                      <span style={{ marginLeft: '12px', color: '#666', fontSize: '14px' }}>
                        (Distance: {waypoint.distance.toFixed(2)} km)
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
            <div style={{ 
              marginTop: '12px', 
              padding: '10px', 
              background: '#BBDEFB', 
              borderRadius: '8px',
              fontSize: '13px',
              color: '#1565C0'
            }}>
              💡 {language === 'ta' 
                ? 'இந்த பாதை VRP (வாகன ரூட்டிங் பிரச்சனை) தீர்வு மூலம் மேம்படுத்தப்பட்டது' 
                : 'This route is optimized using VRP (Vehicle Routing Problem) solver'}
            </div>
          </div>
        )}

        {/* Cost Distribution (Shapley Value) */}
        {routeDetails.costDistribution && Object.keys(routeDetails.costDistribution).length > 0 && (
          <div style={{
            marginBottom: '20px',
            padding: '16px',
            background: '#FFF3E0',
            borderRadius: '12px',
            border: '2px solid #FF9800'
          }}>
            <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: '#E65100' }}>
              <FaCalculator />
              {language === 'ta' ? 'நியாயமான செலவு பகிர்வு (Shapley Value)' : 'Fair Cost Distribution (Shapley Value)'}
            </h3>
            <p style={{ marginBottom: '12px', fontSize: '14px', color: '#666' }}>
              {language === 'ta' 
                ? 'செலவு விளையாட்டு கோட்பாட்டின் Shapley மதிப்பைப் பயன்படுத்தி நியாயமாக பகிர்ந்து கொள்ளப்படுகிறது'
                : 'Cost is fairly distributed using Shapley Value from game theory, considering distance and contribution'}
            </p>
            <div style={{ marginTop: '16px' }}>
              <h4 style={{ marginBottom: '10px', fontSize: '14px', fontWeight: '600' }}>
                {language === 'ta' ? 'ஒவ்வொரு விவசாயியின் செலவு:' : 'Cost per Farmer:'}
              </h4>
              <div style={{ display: 'grid', gap: '8px' }}>
                {Object.entries(routeDetails.costDistribution).map(([farmerId, cost]) => (
                  <div key={farmerId} style={{
                    padding: '12px',
                    background: 'white',
                    borderRadius: '8px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    border: '1px solid #FFCC80'
                  }}>
                    <span style={{ fontWeight: '600' }}>
                      {language === 'ta' ? 'விவசாயி' : 'Farmer'} {farmerId.toString().slice(-4)}
                    </span>
                    <span style={{ fontWeight: '700', color: '#E65100', fontSize: '16px' }}>
                      ₹{Number(cost).toFixed(2)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div style={{ 
              marginTop: '12px', 
              padding: '10px', 
              background: '#FFE0B2', 
              borderRadius: '8px',
              fontSize: '13px',
              color: '#E65100'
            }}>
              💡 {language === 'ta' 
                ? 'Shapley மதிப்பு ஒவ்வொரு விவசாயியின் பங்களிப்பையும் (தூரம், வரிசை) கணக்கில் எடுத்துக்கொண்டு நியாயமான செலவைக் கணக்கிடுகிறது'
                : 'Shapley Value calculates fair cost considering each farmer\'s contribution (distance, order, quantity)'}
            </div>
          </div>
        )}

        {/* Clustering Info */}
        {pool.clusterGroup && pool.clusterGroup.length > 0 && (
          <div style={{
            marginBottom: '20px',
            padding: '16px',
            background: '#F3E5F5',
            borderRadius: '12px',
            border: '2px solid #9C27B0'
          }}>
            <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: '#7B1FA2' }}>
              <FaUsersCog />
              {language === 'ta' ? 'கிளஸ்டரிங் (DBSCAN)' : 'Clustering (DBSCAN)'}
            </h3>
            <p style={{ fontSize: '14px', color: '#666', marginBottom: '10px' }}>
              {language === 'ta' 
                ? 'இந்த பூல் DBSCAN கிளஸ்டரிங் மூலம் ஒரே திசையில் செல்லும் விவசாயிகளுடன் தொகுக்கப்பட்டுள்ளது'
                : 'This pool is grouped with farmers going in the same direction using DBSCAN clustering'}
            </p>
            <div style={{ fontSize: '14px', fontWeight: '600', color: '#7B1FA2' }}>
              {language === 'ta' ? 'கிளஸ்டர் உறுப்பினர்கள்:' : 'Cluster Members:'} {pool.clusterGroup.length}
            </div>
          </div>
        )}

        {/* Route Similarity */}
        <div style={{
          padding: '16px',
          background: '#E8F5E9',
          borderRadius: '12px',
          border: '2px solid #4CAF50'
        }}>
          <h3 style={{ marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '8px', color: '#2E7D32' }}>
            <FaMap />
            {language === 'ta' ? 'பாதை ஒற்றுமை (DTW)' : 'Route Similarity (DTW)'}
          </h3>
          <p style={{ fontSize: '14px', color: '#666' }}>
            {language === 'ta' 
              ? 'Dynamic Time Warping (DTW) அல்காரிதம் ஒத்த பாதைகளைக் கண்டறிய பயன்படுத்தப்படுகிறது'
              : 'Dynamic Time Warping (DTW) algorithm is used to identify overlapping routes for better matching'}
          </p>
        </div>
      </div>
    </div>
  );
};

export default TractorPooling;
