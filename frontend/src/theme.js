import { createTheme } from '@mui/material/styles';

// "Cyberpunk" palette, shared with the Add tab (components/add/cyber.js):
// yellow primary, cyan secondary, flat near-black surfaces, sharp corners.
const colors = {
  primary: {
    main: '#FCEE0A',
    light: '#FFF56B',
    dark: '#E3D509',
    contrastText: '#0A0A0A'
  },
  secondary: {
    main: '#00F0FF',
    light: '#66F6FF',
    dark: '#00C4D1',
    contrastText: '#0A0A0A'
  },
  success: {
    main: '#10b981', // Emerald green
    light: '#34d399',
    dark: '#059669'
  },
  warning: {
    main: '#f59e0b', // Amber
    light: '#fbbf24',
    dark: '#d97706'
  },
  error: {
    main: '#ef4444', // Red
    light: '#f87171',
    dark: '#dc2626'
  },
  background: {
    default: '#0A0A0A',
    paper: '#141414'
  },
  text: {
    primary: '#F1F1EE',
    secondary: '#8F8F94',
    disabled: '#5E5E63'
  },
  divider: '#262626'
};

// Typography scale - ReVanced style
const typography = {
  fontFamily: '"Chakra Petch", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  h1: {
    fontSize: '2rem',
    fontWeight: 800,
    lineHeight: 1.1,
    letterSpacing: '-0.02em',
    '@media (min-width:600px)': {
      fontSize: '2.5rem'
    }
  },
  h2: {
    fontSize: '1.5rem',
    fontWeight: 700,
    lineHeight: 1.2,
    letterSpacing: '-0.01em',
    '@media (min-width:600px)': {
      fontSize: '2rem'
    }
  },
  h3: {
    fontSize: '1.25rem',
    fontWeight: 600,
    lineHeight: 1.3,
    '@media (min-width:600px)': {
      fontSize: '1.5rem'
    }
  },
  h4: {
    fontSize: '1.125rem',
    fontWeight: 600,
    lineHeight: 1.4,
    '@media (min-width:600px)': {
      fontSize: '1.25rem'
    }
  },
  h5: {
    fontSize: '1rem',
    fontWeight: 600,
    lineHeight: 1.5
  },
  h6: {
    fontSize: '0.875rem',
    fontWeight: 600,
    lineHeight: 1.5
  },
  body1: {
    fontSize: '0.875rem',
    lineHeight: 1.6,
    fontWeight: 400,
    '@media (min-width:600px)': {
      fontSize: '1rem'
    }
  },
  body2: {
    fontSize: '0.8125rem',
    lineHeight: 1.6,
    fontWeight: 400,
    '@media (min-width:600px)': {
      fontSize: '0.875rem'
    }
  },
  button: {
    fontSize: '0.875rem',
    fontWeight: 600,
    textTransform: 'uppercase',
    letterSpacing: '0.08em'
  },
  caption: {
    fontSize: '0.75rem',
    lineHeight: 1.5,
    fontWeight: 400
  }
};

// Component overrides - ReVanced style
const components = {
  MuiAppBar: {
    styleOverrides: {
      root: {
        backgroundColor: colors.background.default,
        backgroundImage: 'none',
        color: colors.text.primary,
        boxShadow: 'none',
        borderBottom: `1px solid ${colors.divider}`
      }
    }
  },
  MuiCard: {
    styleOverrides: {
      root: {
        borderRadius: 0,
        boxShadow: 'none',
        border: `1px solid ${colors.divider}`,
        backdropFilter: 'blur(10px)',
        backgroundColor: colors.background.paper
      }
    }
  },
  MuiButton: {
    styleOverrides: {
      root: {
        borderRadius: 0,
        padding: '10px 20px',
        fontWeight: 600,
        boxShadow: 'none',
        textTransform: 'uppercase',
        letterSpacing: '0.08em',
        transition: 'background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease',
        '&:hover': {
          boxShadow: 'none'
        }
      },
      contained: {
        backgroundColor: colors.primary.main,
        '&:hover': {
          backgroundColor: colors.primary.dark,
          boxShadow: 'none'
        }
      },
      outlined: {
        borderColor: '#5C5710',
        color: colors.primary.main,
        '&:hover': {
          borderColor: colors.primary.main,
          backgroundColor: '#1C1A05'
        }
      }
    }
  },
  MuiTextField: {
    styleOverrides: {
      root: {
        '& .MuiOutlinedInput-root': {
          borderRadius: 0,
          backgroundColor: colors.background.paper,
          '& fieldset': {
            borderColor: colors.divider,
            borderWidth: '1px'
          },
          '&:hover fieldset': {
            borderColor: colors.text.secondary
          },
          '&.Mui-focused fieldset': {
            borderColor: colors.primary.main,
            borderWidth: '1px'
          }
        },
        '& .MuiInputLabel-root': {
          color: colors.text.secondary
        },
        '& .MuiInputBase-input': {
          color: colors.text.primary
        }
      }
    }
  },
  MuiTableCell: {
    styleOverrides: {
      root: {
        borderBottom: `1px solid ${colors.divider}`,
        padding: '16px 12px',
        fontSize: '0.875rem'
      },
      head: {
        fontWeight: 600,
        backgroundColor: colors.background.default,
        color: colors.text.primary
      }
    }
  },
  MuiTableRow: {
    styleOverrides: {
      root: {
        '&:hover': {
          backgroundColor: colors.background.default
        }
      }
    }
  },
  MuiChip: {
    styleOverrides: {
      root: {
        borderRadius: 0,
        fontWeight: 600,
        letterSpacing: '0.04em',
        backgroundColor: colors.background.default,
        color: colors.text.primary
      }
    }
  },
  MuiPaper: {
    styleOverrides: {
      root: {
        borderRadius: 0,
        backgroundColor: colors.background.paper,
        backgroundImage: 'none'
      }
    }
  },
  MuiBottomNavigation: {
    styleOverrides: {
      root: {
        backgroundColor: '#0F0F0F',
        borderTop: `1px solid ${colors.divider}`,
        boxShadow: 'none'
      }
    }
  },
  MuiBottomNavigationAction: {
    styleOverrides: {
      root: {
        color: colors.text.secondary,
        '&.Mui-selected': {
          color: colors.primary.main
        }
      }
    }
  },
  MuiSelect: {
    styleOverrides: {
      root: {
        backgroundColor: colors.background.paper,
        color: colors.text.primary
      }
    }
  },
  MuiMenuItem: {
    styleOverrides: {
      root: {
        backgroundColor: colors.background.paper,
        color: colors.text.primary,
        '&:hover': {
          backgroundColor: colors.background.default
        }
      }
    }
  },
  MuiDialog: {
    styleOverrides: {
      paper: {
        border: `1px solid ${colors.divider}`,
        backgroundImage: 'none'
      }
    }
  },
  MuiDialogTitle: {
    styleOverrides: {
      root: {
        textTransform: 'uppercase',
        letterSpacing: '0.06em'
      }
    }
  },
  MuiAlert: {
    styleOverrides: {
      root: {
        borderRadius: 0,
        border: `1px solid ${colors.divider}`,
        '& .MuiAlert-icon': {
          color: colors.text.primary
        }
      },
      standardError: {
        backgroundColor: 'rgba(239, 68, 68, 0.1)',
        borderColor: colors.error.main,
        '& .MuiAlert-icon': {
          color: colors.error.main
        }
      },
      standardSuccess: {
        backgroundColor: 'rgba(16, 185, 129, 0.1)',
        borderColor: colors.success.main,
        '& .MuiAlert-icon': {
          color: colors.success.main
        }
      }
    }
  }
};

// Create the theme
const theme = createTheme({
  palette: colors,
  typography,
  components,
  // Sharp corners everywhere: sx borderRadius multiples resolve to 0 too.
  shape: {
    borderRadius: 0
  },
  spacing: 8,
  breakpoints: {
    values: {
      xs: 0,
      sm: 600,
      md: 960,
      lg: 1280,
      xl: 1920
    }
  }
});

export default theme;
