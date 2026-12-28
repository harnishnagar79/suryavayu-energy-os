// ============================================
// TASK ROUTES — routes/tasks.js
// Handles: Assign tasks, view tasks, update status
// Base URL: /api/tasks
// ============================================
const express = require('express');
const router  = express.Router();
const db      = require('../config/db');
const { requireLogin, requireBoss } = require('../middleware/auth');
const { notifyTaskAssigned } = require('../services/notifications');

async function getEmployeeRow(userId) {
  const [rows] = await db.query('SELECT * FROM employees WHERE user_id = ? LIMIT 1', [userId]);
  return rows[0] || null;
}

// ── GET /api/tasks ───────────────────────────
// Boss sees all tasks, Employee sees their own (matched via employees.id)
router.get('/', require('../middleware/auth').requireStaff, async (req, res) => {
  try {
    const user = req.session.user;
    let rows;
    if (user.role === 'boss') {
      [rows] = await db.query('SELECT * FROM tasks ORDER BY created_at DESC');
    } else {
      const emp = await getEmployeeRow(user.id);
      if (!emp) return res.json({ success: true, tasks: [] });
      [rows] = await db.query(
        'SELECT * FROM tasks WHERE emp_id = ? ORDER BY created_at DESC',
        [emp.id]
      );
    }
    res.json({ success: true, tasks: rows });
  } catch (err) {
    res.status(500).json({ error: 'Failed to load tasks' });
  }
});

// ── POST /api/tasks ──────────────────────────
// Assign a task to employee (boss only)
// Body: { emp_id, emp_name, title, description, due_date }
router.post('/', requireBoss, async (req, res) => {
  const { emp_id, emp_name, title, description, due_date } = req.body;
  if (!emp_id || !title) return res.status(400).json({ error: 'Employee and title required' });
  try {
    const selectedEmployee=await require('../services/access').activeEmployee(emp_id);
    if(!selectedEmployee)return res.status(400).json({error:'Active employee required'});
    const [result] = await db.query(
      'INSERT INTO tasks (emp_id, emp_name, title, description, due_date, created_by) VALUES (?,?,?,?,?,?)',
      [selectedEmployee.id, selectedEmployee.name, title, description || '', due_date || null, req.session.user.id]
    );
    const [[employee]] = await db.query(
      'SELECT e.user_id AS userId, e.phone, e.email FROM employees e WHERE e.id = ? LIMIT 1',
      [emp_id]
    );
    if (employee) {
      await notifyTaskAssigned({
        taskId: result.insertId,
        employee: { userId: employee.userId, phone: employee.phone, email: employee.email },
        title, dueDate: due_date, description
      });
    }
    res.json({ success: true, message: `Task assigned to ${emp_name}` });
  } catch (err) {
    res.status(500).json({ error: 'Failed to assign task' });
  }
});

// ── PUT /api/tasks/:id ───────────────────────
// Update task status (boss = any task, employee = only their own assigned task)
// Body: { status } — 'pending' | 'in_progress' | 'completed'
router.put('/:id', requireLogin, async (req, res) => {
  const { status } = req.body;
  if(!['pending','in_progress','completed'].includes(status))return res.status(400).json({error:'Invalid status'});
  try {
    const user = req.session.user;
    if (user.role === 'employee') {
      const emp = await getEmployeeRow(user.id);
      const [[task]] = await db.query('SELECT emp_id FROM tasks WHERE id = ?', [req.params.id]);
      if (!task || !emp || task.emp_id !== emp.id) {
        return res.status(403).json({ error: 'You can only update tasks assigned to you' });
      }
    } else if (user.role !== 'boss') {
      return res.status(403).json({ error: 'Staff access required' });
    }
    const [update]=await db.query('UPDATE tasks SET status = ? WHERE id = ?', [status, req.params.id]);
    if(!update.affectedRows)return res.status(404).json({error:'Task not found'});
    res.json({ success: true, message: 'Task updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update task' });
  }
});

// ── DELETE /api/tasks/:id ────────────────────
// Delete a task (boss only)
router.delete('/:id', requireBoss, async (req, res) => {
  try {
    await db.query('DELETE FROM tasks WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Task deleted' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete task' });
  }
});

module.exports = router;
