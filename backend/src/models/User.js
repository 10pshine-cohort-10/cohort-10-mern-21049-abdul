// @ts-check

const mongoose = require('mongoose')

/** @this {import('mongoose').Document} */
function isEmailVerified() {
  return this.get('emailVerified') === true
}

const pendingCredentialsSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name must be 100 characters or fewer'],
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    verificationTokenHash: {
      type: String,
      required: true,
      select: false,
    },
  },
  { _id: false },
)

const userSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: isEmailVerified,
      trim: true,
      minlength: [2, 'Full name must be at least 2 characters'],
      maxlength: [100, 'Full name must be 100 characters or fewer'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      trim: true,
      lowercase: true,
      unique: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email format'],
    },
    passwordHash: {
      type: String,
      required: isEmailVerified,
      select: false,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      select: false,
    },
    pendingCredentials: {
      type: pendingCredentialsSchema,
      select: false,
    },
  },
  { timestamps: true },
)

module.exports = mongoose.model('User', userSchema)
