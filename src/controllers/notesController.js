const Note = require('../models/Note');
const AppError = require('../utils/AppError');
const { assertResourceOwnership } = require('../middleware/auth');
const { validateNoteInput, validateObjectId } = require('../utils/validators');
const { EVENTS, appEvents } = require('../events/appEvents');

async function findOwnedNoteOrThrow(noteId, userId) {
  validateObjectId(noteId, 'note ID');
  const note = await Note.findById(noteId);

  if (!note) {
    throw new AppError('Note not found', 404, 'NOTE_NOT_FOUND');
  }

  assertResourceOwnership(note.owner, userId);
  return note;
}

/**
 * POST /api/notes
 * Creates a new personal note associated with the authenticated user.
 */
async function createNote(req, res, next) {
  try {
    const validated = validateNoteInput(req.body, { partial: false });

    const note = await Note.create({
      ...validated,
      owner: req.user.id,
    });

    appEvents.publish(EVENTS.NOTE_CREATED, {
      noteId: note._id.toString(),
      title: note.title,
      userId: req.user.id,
      username: req.user.username,
    });

    res.status(201).json({
      success: true,
      message: 'Note created successfully',
      data: {
        note: note.toJSON(),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/notes
 * Lists all notes belonging to the authenticated user.
 */
async function getNotes(req, res, next) {
  try {
    const notes = await Note.find({ owner: req.user.id }).sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: notes.length,
      data: {
        notes: notes.map((note) => note.toJSON()),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/notes/:id
 * Fetches a single note if owned by the authenticated user.
 */
async function getNoteById(req, res, next) {
  try {
    const note = await findOwnedNoteOrThrow(req.params.id, req.user.id);

    res.status(200).json({
      success: true,
      data: {
        note: note.toJSON(),
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * PUT /api/notes/:id & PATCH /api/notes/:id
 * Updates a note after validating input and verifying ownership.
 */
function buildUpdateNoteHandler({ partial }) {
  return async function updateNote(req, res, next) {
    try {
      const note = await findOwnedNoteOrThrow(req.params.id, req.user.id);
      const updates = validateNoteInput(req.body, { partial });

      Object.assign(note, updates);
      await note.save();

      appEvents.publish(EVENTS.NOTE_UPDATED, {
        noteId: note._id.toString(),
        userId: req.user.id,
        username: req.user.username,
      });

      res.status(200).json({
        success: true,
        message: 'Note updated successfully',
        data: {
          note: note.toJSON(),
        },
      });
    } catch (err) {
      next(err);
    }
  };
}

/**
 * DELETE /api/notes/:id
 * Deletes a note after verifying ownership.
 */
async function deleteNote(req, res, next) {
  try {
    const note = await findOwnedNoteOrThrow(req.params.id, req.user.id);
    await note.deleteOne();

    appEvents.publish(EVENTS.NOTE_DELETED, {
      noteId: note._id.toString(),
      userId: req.user.id,
      username: req.user.username,
    });

    res.status(200).json({
      success: true,
      message: 'Note deleted successfully',
      data: {
        id: note._id.toString(),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createNote,
  getNotes,
  getNoteById,
  replaceNote: buildUpdateNoteHandler({ partial: false }),
  updateNote: buildUpdateNoteHandler({ partial: true }),
  deleteNote,
};
