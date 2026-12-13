const mongoose = require('mongoose');

const noteSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Note title is required'],
      trim: true,
      minlength: [1, 'Note title cannot be empty'],
      maxlength: [150, 'Note title must not exceed 150 characters'],
    },
    content: {
      type: String,
      required: [true, 'Note content is required'],
      trim: true,
      minlength: [1, 'Note content cannot be empty'],
      maxlength: [10000, 'Note content must not exceed 10000 characters'],
    },
    tags: {
      type: [String],
      default: [],
    },
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        if (ret.owner && typeof ret.owner === 'object' && ret.owner._id) {
          ret.owner = ret.owner._id.toString();
        } else if (ret.owner) {
          ret.owner = ret.owner.toString();
        }
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

module.exports = mongoose.model('Note', noteSchema);
