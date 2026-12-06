import { configureStore } from "@reduxjs/toolkit";
import universityReducer from "./universitySlice";

export const store = configureStore({
  reducer: {
    university: universityReducer,
  },
});