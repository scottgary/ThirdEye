import React, { createContext, useContext, useState, useEffect } from 'react';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [authType, setAuthType] = useState(null); // 'session' or 'okta'
  const [loading, setLoading] = useState(true);

  // Initialize auth state from localStorage on mount
  useEffect(() => {
    const savedToken = localStorage.getItem('authToken');
    const savedAuthType = localStorage.getItem('authType');

    if (savedToken && savedAuthType === 'session') {
      // Verify session token is still valid
      verifySession(savedToken);
    } else {
      setLoading(false);
    }
  }, []);

  const verifySession = async (sessionToken) => {
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${sessionToken}`
        }
      });

      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
        setToken(sessionToken);
        setAuthType('session');
      } else {
        // Token invalid, clear storage
        localStorage.removeItem('authToken');
        localStorage.removeItem('authType');
      }
    } catch (error) {
      console.error('Session verification error:', error);
      localStorage.removeItem('authToken');
      localStorage.removeItem('authType');
    } finally {
      setLoading(false);
    }
  };

  const loginWithBasicAuth = async (email, password) => {
    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ email, password })
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.message || 'Login failed');
      }

      const data = await response.json();

      // Store token and auth type
      localStorage.setItem('authToken', data.token);
      localStorage.setItem('authType', 'session');

      setToken(data.token);
      setUser(data.user);
      setAuthType('session');

      return data;
    } catch (error) {
      throw error;
    }
  };

  const loginWithOkta = async (oktaUser, oktaToken) => {
    // Fetch user data from backend (JIT provisioning happens here)
    try {
      const response = await fetch('/api/auth/me', {
        headers: {
          'Authorization': `Bearer ${oktaToken}`
        }
      });

      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
        setToken(oktaToken);
        setAuthType('okta');
        localStorage.setItem('authType', 'okta');
      } else {
        console.error('Failed to fetch Okta user data from backend');
        // Fallback to claims data
        setUser({
          email: oktaUser.email || oktaUser.sub,
          role: 'admin',
          authType: 'okta'
        });
        setToken(oktaToken);
        setAuthType('okta');
        localStorage.setItem('authType', 'okta');
      }
    } catch (error) {
      console.error('Error fetching Okta user data:', error);
      // Fallback to claims data
      setUser({
        email: oktaUser.email || oktaUser.sub,
        role: 'admin',
        authType: 'okta'
      });
      setToken(oktaToken);
      setAuthType('okta');
      localStorage.setItem('authType', 'okta');
    }
  };

  const logout = async () => {
    if (authType === 'session' && token) {
      // Destroy session on backend
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${token}`
          }
        });
      } catch (error) {
        console.error('Logout error:', error);
      }
    }

    // Clear local state
    setUser(null);
    setToken(null);
    setAuthType(null);
    localStorage.removeItem('authToken');
    localStorage.removeItem('authType');
  };

  const changePassword = async (oldPassword, newPassword) => {
    if (authType !== 'session' || !token) {
      throw new Error('Password change only available for basic auth users');
    }

    const response = await fetch('/api/auth/change-password', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ oldPassword, newPassword })
    });

    if (!response.ok) {
      const error = await response.json();
      throw new Error(error.message || 'Password change failed');
    }

    const data = await response.json();

    // Update user to clear force_password_change flag
    setUser(prev => ({ ...prev, force_password_change: false }));

    return data;
  };

  const value = {
    user,
    token,
    authType,
    loading,
    isAuthenticated: !!user && !!token,
    loginWithBasicAuth,
    loginWithOkta,
    logout,
    changePassword
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return context;
};
