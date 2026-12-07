import { createSlice, createAsyncThunk } from "@reduxjs/toolkit";
import api from "../api/axiosInstance";

export const fetchDashboardData = createAsyncThunk(
  "university/fetchAll",
  async (_, { rejectWithValue }) => {
    try {
      let role = "";
      try {
        role = JSON.parse(localStorage.getItem("user") || "{}").role || "";
      } catch {
        /* use the least privileged default */
      }
      const [depts, students, faculty, courses, fees, notices, assignments] =
        await Promise.all([
          api.get("/departments"),
          api.get("/students"),
          api.get("/faculty"),
          api.get("/courses"),
          role === "Faculty"
            ? Promise.resolve({ data: [] })
            : api.get("/ops/fees"),
          api.get("/ops/notices"),
          api.get("/ops/assignments"),
        ]);

      return {
        departments: depts.data,
        students: students.data,
        faculty: faculty.data,
        courses: courses.data,
        fees: fees.data,
        notices: notices.data,
        assignments: assignments.data,
      };
    } catch (err) {
      return rejectWithValue(
        err.response?.data?.message || "Failed to load data",
      );
    }
  },
);

const universitySlice = createSlice({
  name: "university",
  initialState: {
    departments: [],
    students: [],
    faculty: [],
    courses: [],
    fees: [],
    notices: [],
    assignments: [],
    loading: true,
    error: null,
  },
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(fetchDashboardData.pending, (state) => {
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchDashboardData.fulfilled, (state, action) => {
        state.loading = false;
        Object.assign(state, action.payload);
      })
      .addCase(fetchDashboardData.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload;
      });
  },
});

export default universitySlice.reducer;
