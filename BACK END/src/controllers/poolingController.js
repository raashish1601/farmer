const Pool = require('../models/Pool');
const optimizationService = require('../services/optimizationService');
const weatherService = require('../services/weatherService');
const routeMatchingService = require('../services/routeMatchingService');
const geocodingService = require('../services/geocodingService');

// @desc    Create new tractor pool
// @route   POST /api/pooling/create
// @access  Private (Farmer only)
exports.createPool = async (req, res) => {
  try {
    const { date, route, capacity, estimatedCost, notes } = req.body;

    // Create pool first
    const pool = await Pool.create({
      creatorId: req.user.id,
      date,
      route: {
        from: route.from,
        to: route.to,
        fromPincode: route.fromPincode || req.user.location.pincode
      },
      capacity,
      estimatedCost,
      notes,
      joinedFarmers: []
    });

    // Run optimization in background (don't block response)
    optimizationService.optimizePool(pool, []).then(async (optimizationResult) => {
      try {
        // Update pool with optimization results
        pool.route.fromCoordinates = optimizationResult.geocodedData.from;
        pool.route.toCoordinates = optimizationResult.geocodedData.to;
        pool.weatherCheck = {
          ...optimizationResult.weatherData,
          checkedAt: new Date()
        };
        pool.optimizedRoute = optimizationResult.optimizedRoute;
        pool.costDistribution = optimizationResult.costDistribution;

        // Check if weather blocks the transport
        if (!optimizationResult.weatherData.safe) {
          pool.status = 'WeatherBlocked';
        }

        await pool.save();
      } catch (err) {
        console.error('Error updating pool with optimization:', err);
      }
    }).catch(err => {
      console.error('Optimization error:', err);
    });

    await pool.populate('creatorId', 'name phone location.village');

    res.status(201).json({
      success: true,
      message: 'Tractor pool created successfully. Optimization in progress...',
      data: pool
    });
  } catch (error) {
    console.error('Create pool error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating pool',
      error: error.message
    });
  }
};

// @desc    Get nearby pools
// @route   GET /api/pooling/nearby
// @access  Private (Farmer)
exports.getNearbyPools = async (req, res) => {
  try {
    const { pincode, date } = req.query;
    const searchPincode = pincode || req.user.location.pincode;

    const query = {
      'route.fromPincode': searchPincode,
      status: { $in: ['Open', 'WeatherBlocked'] } // Include weather-blocked pools
    };

    if (date) {
      const searchDate = new Date(date);
      const nextDay = new Date(searchDate);
      nextDay.setDate(nextDay.getDate() + 1);
      
      query.date = {
        $gte: searchDate,
        $lt: nextDay
      };
    } else {
      // Only future pools
      query.date = { $gte: new Date() };
    }

    const pools = await Pool.find(query)
      .populate('creatorId', 'name phone location.village')
      .populate('joinedFarmers.farmerId', 'name location.village')
      .sort({ date: 1 });

    // Re-check weather for pools (in background)
    pools.forEach(pool => {
      if (pool.route.fromCoordinates && pool.route.toCoordinates) {
        const avgLat = (pool.route.fromCoordinates.lat + pool.route.toCoordinates.lat) / 2;
        const avgLng = (pool.route.fromCoordinates.lng + pool.route.toCoordinates.lng) / 2;
        
        weatherService.checkWeatherForTransport(avgLat, avgLng, pool.date).then(async (weather) => {
          if (pool.weatherCheck?.safe !== weather.safe) {
            pool.weatherCheck = { ...weather, checkedAt: new Date() };
            pool.status = weather.safe ? 'Open' : 'WeatherBlocked';
            await pool.save();
          }
        }).catch(err => console.error('Weather check error:', err));
      }
    });

    res.status(200).json({
      success: true,
      count: pools.length,
      data: pools
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching pools',
      error: error.message
    });
  }
};

// @desc    Join existing pool
// @route   POST /api/pooling/join/:id
// @access  Private (Farmer)
exports.joinPool = async (req, res) => {
  try {
    const pool = await Pool.findById(req.params.id);

    if (!pool) {
      return res.status(404).json({
        success: false,
        message: 'Pool not found'
      });
    }

    // Check if pool is open
    if (pool.status !== 'Open' && pool.status !== 'WeatherBlocked') {
      return res.status(400).json({
        success: false,
        message: 'This pool is not accepting new members'
      });
    }

    // Check if already joined or is creator
    const alreadyJoined = pool.joinedFarmers.some(
      farmer => farmer.farmerId.toString() === req.user.id
    );
    const isCreator = pool.creatorId.toString() === req.user.id;

    if (alreadyJoined || isCreator) {
      return res.status(400).json({
        success: false,
        message: 'You are already part of this pool'
      });
    }

    // Check capacity
    const currentCount = pool.joinedFarmers.length + 1; // +1 for creator
    if (currentCount >= pool.capacity) {
      return res.status(400).json({
        success: false,
        message: 'Pool is already full'
      });
    }

    // Add farmer to pool
    pool.joinedFarmers.push({
      farmerId: req.user.id,
      joinedAt: new Date()
    });

    await pool.save();

    // Update route with new farmer (Dynamic VRP)
    optimizationService.updateRouteWithNewFarmer(pool, req.user.id).then(async (updateResult) => {
      try {
        pool.optimizedRoute = updateResult.optimizedRoute;
        pool.costDistribution = updateResult.costDistribution;
        await pool.save();
      } catch (err) {
        console.error('Error updating route:', err);
      }
    }).catch(err => {
      console.error('Route update error:', err);
    });

    await pool.populate('creatorId joinedFarmers.farmerId', 'name phone location.village');

    res.status(200).json({
      success: true,
      message: 'Successfully joined the pool. Route optimization in progress...',
      data: pool
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error joining pool',
      error: error.message
    });
  }
};

// @desc    Leave pool
// @route   DELETE /api/pooling/leave/:id
// @access  Private (Farmer)
exports.leavePool = async (req, res) => {
  try {
    const pool = await Pool.findById(req.params.id);

    if (!pool) {
      return res.status(404).json({
        success: false,
        message: 'Pool not found'
      });
    }

    // Check if user is in the pool
    const farmerIndex = pool.joinedFarmers.findIndex(
      farmer => farmer.farmerId.toString() === req.user.id
    );

    if (farmerIndex === -1) {
      return res.status(400).json({
        success: false,
        message: 'You are not part of this pool'
      });
    }

    // Remove farmer
    pool.joinedFarmers.splice(farmerIndex, 1);

    // Update status back to Open if it was Full
    if (pool.status === 'Full') {
      pool.status = 'Open';
    }

    await pool.save();

    res.status(200).json({
      success: true,
      message: 'Successfully left the pool'
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error leaving pool',
      error: error.message
    });
  }
};

// @desc    Get my pools (created and joined)
// @route   GET /api/pooling/my-pools
// @access  Private (Farmer)
exports.getMyPools = async (req, res) => {
  try {
    // Pools created by user
    const createdPools = await Pool.find({ creatorId: req.user.id })
      .populate('joinedFarmers.farmerId', 'name phone location.village')
      .sort({ date: -1 });

    // Pools joined by user
    const joinedPools = await Pool.find({
      'joinedFarmers.farmerId': req.user.id
    })
      .populate('creatorId', 'name phone location.village')
      .populate('joinedFarmers.farmerId', 'name phone location.village')
      .sort({ date: -1 });

    res.status(200).json({
      success: true,
      data: {
        created: createdPools,
        joined: joinedPools
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching your pools',
      error: error.message
    });
  }
};

// @desc    Update pool status
// @route   PUT /api/pooling/status/:id
// @access  Private (Creator only)
exports.updatePoolStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const pool = await Pool.findById(req.params.id);

    if (!pool) {
      return res.status(404).json({
        success: false,
        message: 'Pool not found'
      });
    }

    // Check if user is creator
    if (pool.creatorId.toString() !== req.user.id) {
      return res.status(403).json({
        success: false,
        message: 'Only pool creator can update status'
      });
    }

    pool.status = status;
    await pool.save();

    res.status(200).json({
      success: true,
      message: 'Pool status updated',
      data: pool
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating pool status',
      error: error.message
    });
  }
};

// @desc    Get optimized route for pool
// @route   GET /api/pooling/route/:id
// @access  Private (Farmer)
exports.getOptimizedRoute = async (req, res) => {
  try {
    const pool = await Pool.findById(req.params.id)
      .populate('creatorId', 'name location')
      .populate('joinedFarmers.farmerId', 'name location');

    if (!pool) {
      return res.status(404).json({
        success: false,
        message: 'Pool not found'
      });
    }

    // Re-optimize if needed
    if (!pool.optimizedRoute || !pool.optimizedRoute.waypoints.length) {
      const allPools = await Pool.find({ status: 'Open', date: pool.date });
      const optimization = await optimizationService.optimizePool(pool, allPools);
      
      pool.optimizedRoute = optimization.optimizedRoute;
      pool.costDistribution = optimization.costDistribution;
      await pool.save();
    }

    res.status(200).json({
      success: true,
      data: {
        route: pool.optimizedRoute,
        costDistribution: pool.costDistribution,
        weather: pool.weatherCheck
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error fetching optimized route',
      error: error.message
    });
  }
};

// @desc    Find suggested pools based on route similarity
// @route   GET /api/pooling/suggestions
// @access  Private (Farmer)
exports.getSuggestedPools = async (req, res) => {
  try {
    const { fromPincode, to, date } = req.query;

    if (!fromPincode || !to || !date) {
      return res.status(400).json({
        success: false,
        message: 'fromPincode, to, and date are required'
      });
    }

    // Find similar direction pools
    const suggestions = await routeMatchingService.findSimilarDirectionPools(
      { pincode: fromPincode },
      { address: to },
      new Date(date)
    );

    // Cluster the suggestions
    const pools = suggestions.map(s => s.pool);
    const clusters = await routeMatchingService.clusterPoolsByDirection(pools);

    res.status(200).json({
      success: true,
      count: suggestions.length,
      data: {
        suggestions: suggestions.map(s => ({
          pool: s.pool,
          similarityScore: s.similarityScore,
          matchReason: s.matchReason,
          directionSimilarity: s.directionSimilarity,
          originDistance: s.originDistance,
          routeOverlap: s.routeOverlap
        })),
        clusters: clusters.clusters.map(cluster => cluster.map(p => p.pool || p))
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error finding suggested pools',
      error: error.message
    });
  }
};

// @desc    Match farmer to best pool
// @route   POST /api/pooling/match
// @access  Private (Farmer)
exports.matchFarmerToPool = async (req, res) => {
  try {
    const { fromPincode, to, date } = req.body;

    if (!fromPincode || !to || !date) {
      return res.status(400).json({
        success: false,
        message: 'fromPincode, to, and date are required'
      });
    }

    // Get farmer's route coordinates
    const fromCoords = await geocodingService.getCoordinatesFromPincode(fromPincode);
    const toCoords = await geocodingService.geocode(to);

    const farmerRoute = {
      from: fromCoords,
      to: toCoords
    };

    // Get available pools
    const availablePools = await Pool.find({
      status: { $in: ['Open', 'WeatherBlocked'] },
      date: {
        $gte: new Date(new Date(date).setHours(0, 0, 0, 0)),
        $lt: new Date(new Date(date).setHours(23, 59, 59, 999))
      }
    })
      .populate('creatorId', 'name location')
      .populate('joinedFarmers.farmerId', 'name location');

    // Match farmer to best pool
    const match = await routeMatchingService.matchFarmerToPool(farmerRoute, availablePools);

    if (!match) {
      return res.status(200).json({
        success: true,
        message: 'No suitable pools found',
        data: null
      });
    }

    res.status(200).json({
      success: true,
      data: {
        recommendedPool: match.pool,
        matchScore: match.matchScore,
        cost: match.cost
      }
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error matching farmer to pool',
      error: error.message
    });
  }
};
