import {
  getAllRooms,
  createRoom,
  updateRoom,
  deleteRoom,
} from "../models/roomModel.js";

const validId = (value) => Number.isInteger(Number(value)) && Number(value) > 0;
const ROOM_TYPES = ["Lecture Hall", "Lab", "Seminar Room"];

export async function fetchRooms(req, res) {
  try {
    const rooms = await getAllRooms({
      department_id: req.query.department_id,
      activeOnly: req.query.activeOnly === "true",
    });
    return res.json(rooms);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

export async function addRoom(req, res) {
  const { department_id, room_number, room_type, capacity, is_active } = req.body;
  if (!validId(department_id) || !String(room_number || "").trim()) {
    return res.status(400).json({ message: "Department and room number are required." });
  }
  if (room_type && !ROOM_TYPES.includes(room_type)) {
    return res.status(400).json({ message: "Invalid room type." });
  }
  try {
    const id = await createRoom({
      department_id,
      room_number,
      room_type,
      capacity,
      is_active: is_active !== undefined ? is_active : 1,
    });
    return res.status(201).json({ message: "Room created successfully.", id });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function editRoom(req, res) {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid room ID." });
  }
  const { department_id, room_number, room_type, capacity, is_active } = req.body;
  if (!validId(department_id) || !String(room_number || "").trim()) {
    return res.status(400).json({ message: "Department and room number are required." });
  }
  try {
    const updated = await updateRoom(req.params.id, {
      department_id,
      room_number,
      room_type,
      capacity,
      is_active: is_active !== undefined ? is_active : 1,
    });
    if (!updated) return res.status(404).json({ message: "Room not found." });
    return res.json({ message: "Room updated successfully." });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}

export async function removeRoom(req, res) {
  if (!validId(req.params.id)) {
    return res.status(400).json({ message: "Invalid room ID." });
  }
  try {
    const deleted = await deleteRoom(req.params.id);
    if (!deleted) return res.status(404).json({ message: "Room not found." });
    return res.json({ message: "Room deleted successfully." });
  } catch (error) {
    return res.status(error.statusCode || 500).json({ message: error.message });
  }
}