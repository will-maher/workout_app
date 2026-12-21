import React, { useState, useEffect } from 'react';
import { Routes, Route, useLocation, useNavigate } from 'react-router-dom';
import {
  AppBar,
  Toolbar,
  Typography,
  Container,
  Box,
  BottomNavigation,
  BottomNavigationAction,
  Paper,
  Alert,
  Button,
} from '@mui/material';
import {
  Add as AddIcon,
  History as HistoryIcon,
  BarChart,
  Menu as MenuIcon,
} from '@mui/icons-material';
import axios from 'axios';

// Import components
import WorkoutEntry from './components/WorkoutEntry';
import WorkoutHistory from './components/WorkoutHistory';
import ExerciseLibrary from './components/ExerciseLibrary';
import Performance from './components/Performance';
import WorkoutPlanner from './components/WorkoutPlanner';
import Goals from './components/Goals';
import GoalDetail from './components/GoalDetail';
import MenuPage from './components/Menu';
import Login from './components/Login';
import Register from './components/Register';

// API base URL configuration
// - CRA dev server (port 3000) talks to the local backend on 5001
// - When served by the backend itself, use same-origin relative URLs
//   (no CORS preflight requests)
// - Any other host (e.g. legacy separate frontend service) targets the
//   production API directly
// REACT_APP_API_URL overrides all of the above when set at build time.
const isLocalhost = ['localhost', '127.0.0.1'].includes(window.location.hostname);
const isCraDevServer = isLocalhost && window.location.port === '3000';
const BACKEND_HOST = 'workoutapp-production-3c56.up.railway.app';
const isSameOriginAsBackend = isLocalhost || window.location.hostname === BACKEND_HOST;

export const API_BASE_URL =
  process.env.REACT_APP_API_URL ??
  (isCraDevServer
    ? 'http://localhost:5001'
    : isSameOriginAsBackend
      ? ''
      : `https://${BACKEND_HOST}`);

// Accent colour for mobility exercises (distinct from the teal strength accent).
// Used as an outline/text accent, so it's a deeper rose that reads on dark.
export const MOBILITY_PINK = '#C2477D';

// For debugging - log the current environment and API URL (only in development)
if (process.env.NODE_ENV === 'development') {
  console.log('Environment:', process.env.NODE_ENV);
  console.log('Hostname:', window.location.hostname);
  console.log('API Base URL:', API_BASE_URL);
}

function App() {
  const [value, setValue] = useState(0);
  const [user, setUser] = useState(null);
  const [showRegister, setShowRegister] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  // Primary action for the current page, surfaced in the app bar. Pages
  // register one via the onHeaderAction prop and clear it on unmount.
  const [headerAction, setHeaderAction] = useState(null);
  
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!statusMessage) return;
    const t = setTimeout(() => setStatusMessage(''), 4000);
    return () => clearTimeout(t);
  }, [statusMessage]);

  // Check for token on mount
  useEffect(() => {
    const token = localStorage.getItem('token');
    if (token) {
      try {
        const payload = JSON.parse(atob(token.split('.')[1]));
        // Check expiry here, otherwise an expired token renders the whole app
        // and the user is bounced back to login by the first failed request.
        if (payload.exp && payload.exp * 1000 <= Date.now()) {
          localStorage.removeItem('token');
          setUser(null);
        } else {
          setUser({ username: payload.username });
        }
      } catch {
        setUser(null);
        localStorage.removeItem('token');
      }
    }
  }, []);

  // Axios interceptor to attach JWT token to all requests
  useEffect(() => {
    const interceptor = axios.interceptors.request.use(
      (config) => {
        const token = localStorage.getItem('token');
        if (token) {
          config.headers['Authorization'] = `Bearer ${token}`;
        }
        
        // Prepend API base URL if the URL starts with /api
        if (config.url && config.url.startsWith('/api')) {
          config.url = API_BASE_URL + config.url;
        }
        
        return config;
      },
      (error) => Promise.reject(error)
    );

    // Response interceptor to handle token expiration
    const responseInterceptor = axios.interceptors.response.use(
      (response) => response,
      (error) => {
        if (error.response?.status === 401 || error.response?.status === 403) {
          localStorage.removeItem('token');
          setUser(null);
          navigate('/login');
        }
        return Promise.reject(error);
      }
    );

    return () => {
      axios.interceptors.request.eject(interceptor);
      axios.interceptors.response.eject(responseInterceptor);
    };
  }, [navigate]);

  // Update navigation value based on current route
  useEffect(() => {
    const path = location.pathname;
    if (path === '/' || path === '/add') setValue(0);
    else if (path === '/history') setValue(1);
    else if (path === '/performance') setValue(2);
    else if (path === '/menu' || path.startsWith('/goals') || path === '/library' || path === '/plan') setValue(3);
  }, [location]);

  const handleLogin = (data) => {
    setUser({ username: data.username });
    setShowRegister(false);
    setValue(0);
    navigate('/add');
  };

  const handleRegister = (data) => {
    setUser({ username: data.username });
    setShowRegister(false);
    setValue(0);
    navigate('/add');
  };

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('cachedPlan'); // Clear cached plan on logout
    setUser(null);
  };

  const handleNavigationChange = (event, newValue) => {
    setValue(newValue);
    if (newValue === 0) navigate('/add');
    else if (newValue === 1) navigate('/history');
    else if (newValue === 2) navigate('/performance');
    else if (newValue === 3) navigate('/menu');
  };

  if (!user) {
    return showRegister ? (
      <Register onRegister={handleRegister} switchToLogin={() => setShowRegister(false)} />
    ) : (
      <Login onLogin={handleLogin} switchToRegister={() => setShowRegister(true)} />
    );
  }

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', minHeight: '100vh' }}>
      <AppBar 
        position="fixed" 
        elevation={0}
        sx={{
          top: 0,
          left: 0,
          right: 0,
          zIndex: 1100,
          borderRadius: 0,
          // Installed on iOS the status bar is translucent (see the
          // apple-mobile-web-app-status-bar-style meta), so the web view runs
          // underneath the clock and Dynamic Island. Pad the bar by the inset
          // so its contents clear them; the bar's own background fills the gap.
          pt: 'env(safe-area-inset-top, 0px)',
        }}
      >
        <Toolbar variant="dense" sx={{ minHeight: 48, px: 2, gap: 1, py: 0 }}>
          <Typography variant="h6" component="div" sx={{ flexGrow: 1, fontWeight: 700, fontSize: 13, lineHeight: 1.2, letterSpacing: '0.18em', textTransform: 'uppercase' }}>
            Workout Tracker
          </Typography>
          {statusMessage ? (
            <Alert
              severity={statusMessage.includes('Error') ? 'error' : 'success'}
              onClose={() => setStatusMessage('')}
              sx={{
                py: 0,
                maxWidth: headerAction ? { xs: '38vw', sm: 240 } : { xs: '55vw', sm: 360 },
                fontSize: 12,
                backgroundColor: 'transparent',
                border: 'none',
                boxShadow: 'none',
                color: statusMessage.includes('Error') ? 'error.main' : 'primary.main',
                '& .MuiAlert-message': {
                  color: 'inherit',
                  padding: '2px 0',
                },
                '& .MuiAlert-icon': {
                  color: 'inherit',
                },
                '& .MuiAlert-action': {
                  color: 'inherit',
                  alignItems: 'center',
                },
              }}
            >
              {statusMessage}
            </Alert>
          ) : null}
          {headerAction ? (
            <Button
              onClick={headerAction.onClick}
              disabled={headerAction.disabled}
              size="small"
              sx={{
                flexShrink: 0,
                height: 28,
                px: 1.5,
                borderRadius: 2,
                fontSize: 12,
                fontWeight: 700,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                whiteSpace: 'nowrap',
                clipPath: 'polygon(0 0, calc(100% - 8px) 0, 100% 8px, 100% 100%, 0 100%)',
                color: '#0A0A0A',
                backgroundColor: 'primary.main',
                '&:hover': { backgroundColor: '#E3D509' },
                '&.Mui-disabled': { color: 'rgba(10,10,10,0.5)', backgroundColor: 'rgba(252,238,10,0.45)' },
              }}
            >
              {headerAction.label}
            </Button>
          ) : null}
        </Toolbar>
      </AppBar>
      


      <Box sx={{ 
        // Fixed AppBar (48px) plus whatever the status bar overlays on iOS.
        pt: 'calc(48px + env(safe-area-inset-top, 0px))',
        // Clear the fixed BottomNavigation: 56px plus the home-indicator inset
        // it pads itself with on iPhone, and a little breathing room.
        pb: 'calc(56px + env(safe-area-inset-bottom, 0px) + 16px)',
        minHeight: '100vh',
        backgroundColor: 'background.default'
      }}>
        <Container
          key={location.pathname}
          maxWidth="md"
          sx={{
            px: 2,
            animation: 'pageFadeIn 0.15s ease',
            '@keyframes pageFadeIn': { from: { opacity: 0 }, to: { opacity: 1 } },
          }}
        >
          <Routes>
            <Route path="/" element={<WorkoutEntry onStatusMessage={setStatusMessage} onHeaderAction={setHeaderAction} />} />
            <Route path="/add" element={<WorkoutEntry onStatusMessage={setStatusMessage} onHeaderAction={setHeaderAction} />} />
            <Route path="/history" element={<WorkoutHistory />} />
            <Route path="/library" element={<ExerciseLibrary />} />
            <Route path="/performance" element={<Performance />} />
            <Route path="/plan" element={<WorkoutPlanner user={user} />} />
            <Route path="/goals" element={<Goals />} />
            <Route path="/goals/:id" element={<GoalDetail />} />
            <Route path="/menu" element={<MenuPage user={user} onNavigate={navigate} onLogout={handleLogout} />} />
            <Route path="/login" element={<Login onLogin={handleLogin} switchToRegister={() => setShowRegister(true)} />} />
            <Route path="/register" element={<Register onRegister={handleRegister} switchToLogin={() => setShowRegister(false)} />} />
          </Routes>
        </Container>
      </Box>

      <Paper 
        sx={{ 
          position: 'fixed', 
          bottom: 0, 
          left: 0, 
          right: 0, 
          zIndex: 1100,
          borderRadius: 0,
          backgroundColor: '#0F0F0F',
        }} 
        elevation={0}
      >
        <BottomNavigation
          value={value}
          onChange={handleNavigationChange}
          showLabels
          sx={{
            height: 56,
            pb: 'env(safe-area-inset-bottom)',
            boxSizing: 'content-box',
            backgroundColor: '#0F0F0F',
            borderTop: '1px solid #262626',
            boxShadow: 'none',
            '& .MuiBottomNavigationAction-root': {
              color: '#8F8F94',
              fontFamily: '"Chakra Petch", "Inter", sans-serif',
              '&.Mui-selected': { color: '#FCEE0A' },
            },
            '& .MuiBottomNavigationAction-label, & .MuiBottomNavigationAction-label.Mui-selected': {
              fontFamily: 'inherit',
              fontSize: 11,
              fontWeight: 600,
              letterSpacing: '0.14em',
              textTransform: 'uppercase',
              mt: '2px',
            },
          }}
        >
          <BottomNavigationAction
            label="Add"
            value={0}
            icon={<AddIcon />}
          />
          <BottomNavigationAction
            label="History"
            value={1}
            icon={<HistoryIcon />}
          />
          <BottomNavigationAction
            label="Performance"
            value={2}
            icon={<BarChart />}
          />
          <BottomNavigationAction
            label="Menu"
            value={3}
            icon={<MenuIcon />}
          />
        </BottomNavigation>
      </Paper>
    </Box>
  );
}

export default App; 