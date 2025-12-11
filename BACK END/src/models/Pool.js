const mongoose = require('mongoose');

const poolSchema = new mongoose.Schema({
  creatorId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  date: {
    type: Date,
    required: [true, 'Transport date is required'],
    validate: {
      validator: function(value) {
        return value >= new Date();
      },
      message: 'Date must be in the future'
    }
  },
  route: {
    from: {
      type: String,
      required: [true, 'Starting location is required']
    },
    to: {
      type: String,
      required: [true, 'Destination is required']
    },
    fromPincode: {
      type: String,
      required: true,
      match: [/^\d{6}$/, 'Invalid pincode']
    },
    // Coordinates for optimization
    fromCoordinates: {
      lat: { type: Number },
      lng: { type: Number }
    },
    toCoordinates: {
      lat: { type: Number },
      lng: { type: Number }
    }
  },
  capacity: {
    type: Number,
    required: [true, 'Capacity is required'],
    min: [2, 'Capacity must be at least 2'],
    max: [6, 'Capacity cannot exceed 6']
  },
  joinedFarmers: [{
    farmerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    },
    joinedAt: {
      type: Date,
      default: Date.now
    }
  }],
  estimatedCost: {
    type: Number,
    required: true
  },
  costPerFarmer: {
    type: Number
  },
  // Optimized route data
  optimizedRoute: {
    waypoints: [{
      farmerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      lat: Number,
      lng: Number,
      order: Number,
      distance: Number
    }],
    totalDistance: Number,
    estimatedTime: Number, // in minutes
    optimizedAt: Date
  },
  // Weather check data
  weatherCheck: {
    safe: Boolean,
    condition: String,
    message: String,
    recommendation: String,
    checkedAt: Date,
    details: {
      rain: String,
      windSpeed: String,
      visibility: String,
      temperature: String
    }
  },
  // Cost splitting using Shapley value
  costDistribution: {
    type: Map,
    of: Number // farmerId -> cost
  },
  // Clustering data
  clusterId: String,
  clusterGroup: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  status: {
    type: String,
    enum: ['Open', 'Full', 'Completed', 'Cancelled', 'WeatherBlocked'],
    default: 'Open'
  },
  notes: {
    type: String,
    maxlength: 300
  }
}, {
  timestamps: true
});

// Calculate cost per farmer before saving
poolSchema.pre('save', function(next) {
  const totalParticipants = this.joinedFarmers.length + 1; // +1 for creator
  this.costPerFarmer = this.estimatedCost / totalParticipants;
  
  // Update status based on capacity
  if (totalParticipants >= this.capacity) {
    this.status = 'Full';
  }
  
  next();
});

// Index for efficient querying
poolSchema.index({ 'route.fromPincode': 1, status: 1, date: 1 });
poolSchema.index({ creatorId: 1 });

module.exports = mongoose.model('Pool', poolSchema);
