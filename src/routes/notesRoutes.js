const express = require('express');
const {
  createNote,
  getNotes,
  getNoteById,
  replaceNote,
  updateNote,
  deleteNote,
} = require('../controllers/notesController');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Protect all Notes API endpoints with JWT authentication.
router.use(authenticate);

router.post('/', createNote);
router.get('/', getNotes);
router.get('/:id', getNoteById);
router.put('/:id', replaceNote);
router.patch('/:id', updateNote);
router.delete('/:id', deleteNote);

module.exports = router;
