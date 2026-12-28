import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import axiosInstance from '@/lib/axios';
import { logout, setCredentials } from './authSlice';

export interface UserProfile {
  id?: number;
  firstName: string;
  lastName: string;
  email: string;
  phoneNumber: string;
  clientCode: string;
}

interface UserState {
  profile: UserProfile | null;
  loading: boolean;
  error: string | null;
}

const initialState: UserState = {
  profile: null,
  loading: false,
  error: null,
};

export const fetchUserProfile = createAsyncThunk(
  'user/fetchProfile',
  async (phoneNumber: string, { rejectWithValue }) => {
    try {
      const response = await axiosInstance.get(`/users/${phoneNumber}`);
      return response.data.data as UserProfile;
    } catch (err: unknown) {
      const error = err as { response?: { data?: { message?: string } } };
      return rejectWithValue(error?.response?.data?.message || 'Failed to fetch profile');
    }
  }
);

const userSlice = createSlice({
  name: 'user',
  initialState,
  reducers: {
    setProfile(state, action: PayloadAction<UserProfile>) {
      state.profile = action.payload;
    },
    clearProfile(state) {
      state.profile = null;
      state.loading = false;
      state.error = null;
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(logout, (state) => {
        state.profile = null;
        state.loading = false;
        state.error = null;
      })
      .addCase(setCredentials, (state) => {
        // Always drop previous user's profile when switching or signing in with credentials
        state.profile = null;
        state.error = null;
      })
      .addCase(fetchUserProfile.pending, (state, action) => {
        if (state.profile && state.profile.phoneNumber !== action.meta.arg) {
          state.profile = null;
        }
        state.loading = true;
        state.error = null;
      })
      .addCase(fetchUserProfile.fulfilled, (state, action) => {
        state.loading = false;
        const activePhone =
          typeof window !== 'undefined' ? localStorage.getItem('userPhone') : null;
        if (activePhone && action.meta.arg !== activePhone) {
          return;
        }
        state.profile = action.payload;
      })
      .addCase(fetchUserProfile.rejected, (state, action) => {
        state.loading = false;
        state.profile = null;
        state.error = action.payload as string;
      });
  },
});

export const { setProfile, clearProfile } = userSlice.actions;
export default userSlice.reducer;
