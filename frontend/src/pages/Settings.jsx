import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import UserManagement from '../components/UserManagement';
import {
  Users, Moon, Sun, Key, Info, ChevronLeft, Bell
} from 'lucide-react';

export default function Settings() {
  const navigate = useNavigate();
  const { user, authType } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [activeTab, setActiveTab] = useState('users');

  const tabs = [
    { id: 'users', label: 'Users', icon: Users, requireAdmin: true },
    { id: 'theme', label: 'Theme', icon: theme === 'dark' ? Moon : Sun, requireAdmin: false },
    { id: 'security', label: 'Security', icon: Key, requireAdmin: false },
    { id: 'notifications', label: 'Notifications', icon: Bell, requireAdmin: false },
    { id: 'about', label: 'About', icon: Info, requireAdmin: false },
  ];

  // Filter tabs based on permissions
  const visibleTabs = tabs.filter(tab => {
    if (tab.requireAdmin) {
      return ['admin', 'superadmin'].includes(user?.role);
    }
    return true;
  });

  return (
    <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
      {/* Header */}
      <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-4">
            <button
              onClick={() => navigate('/')}
              className="p-2 text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-3">
              <img
                src="/icon.png"
                alt="ThirdEye Logo"
                className="h-8 w-8 object-contain"
              />
              <h1 className="text-xl font-bold text-gray-900 dark:text-white">Settings</h1>
            </div>
          </div>
          <span className="text-xs text-gray-500 dark:text-gray-400 hidden sm:inline-block">
            {user?.email}
          </span>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Sidebar */}
          <div className="lg:col-span-1">
            <nav className="bg-white dark:bg-gray-800 rounded-lg shadow p-2 space-y-1">
              {visibleTabs.map((tab) => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg transition-all ${
                      activeTab === tab.id
                        ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 font-medium'
                        : 'text-gray-700 dark:text-gray-300 hover:bg-gray-50 dark:hover:bg-gray-700'
                    }`}
                  >
                    <Icon className="h-5 w-5" />
                    {tab.label}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Content */}
          <div className="lg:col-span-3">
            <div className="bg-white dark:bg-gray-800 rounded-lg shadow p-6">
              {activeTab === 'users' && <UserManagement />}
              {activeTab === 'theme' && <ThemeSettings theme={theme} toggleTheme={toggleTheme} />}
              {activeTab === 'security' && <SecuritySettings authType={authType} />}
              {activeTab === 'notifications' && <NotificationSettings />}
              {activeTab === 'about' && <AboutSettings />}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ThemeSettings({ theme, toggleTheme }) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Theme Preferences</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Customize the appearance of the application
        </p>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
          <div className="flex items-center gap-3">
            {theme === 'dark' ? (
              <Moon className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            ) : (
              <Sun className="h-5 w-5 text-indigo-600 dark:text-indigo-400" />
            )}
            <div>
              <p className="font-medium text-gray-900 dark:text-white">Dark Mode</p>
              <p className="text-sm text-gray-500 dark:text-gray-400">
                Currently using {theme === 'dark' ? 'dark' : 'light'} theme
              </p>
            </div>
          </div>
          <button
            onClick={toggleTheme}
            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
              theme === 'dark' ? 'bg-indigo-600' : 'bg-gray-200'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                theme === 'dark' ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>
    </div>
  );
}

function SecuritySettings({ authType }) {
  const navigate = useNavigate();

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Security</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Manage your security settings and authentication
        </p>
      </div>

      <div className="space-y-4">
        <div className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-gray-900 dark:text-white">Authentication Type</p>
              <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                {authType === 'session' ? 'Basic Authentication (Email/Password)' : 'Okta SSO'}
              </p>
            </div>
            <span className="px-3 py-1 text-xs font-medium rounded-full bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300">
              Active
            </span>
          </div>
        </div>

        {authType === 'session' && (
          <div className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-medium text-gray-900 dark:text-white">Password</p>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                  Change your password to keep your account secure
                </p>
              </div>
              <button
                onClick={() => navigate('/change-password')}
                className="px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all text-sm"
              >
                Change Password
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function NotificationSettings() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">Notifications</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Configure how you receive notifications
        </p>
      </div>

      <div className="text-center py-12">
        <Bell className="h-12 w-12 text-gray-400 mx-auto mb-4" />
        <p className="text-gray-500 dark:text-gray-400">
          Notification settings will be available soon
        </p>
      </div>
    </div>
  );
}

function AboutSettings() {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">About ThirdEye</h2>
        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
          Application information and version details
        </p>
      </div>

      <div className="space-y-4">
        <div className="p-6 border border-gray-200 dark:border-gray-700 rounded-lg text-center">
          <img
            src="/icon.png"
            alt="ThirdEye Logo"
            className="h-16 w-16 object-contain mx-auto mb-4"
          />
          <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-2">ThirdEye Admin</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
            Service status monitoring and management dashboard
          </p>
          <div className="inline-block px-3 py-1 bg-indigo-100 dark:bg-indigo-900/30 text-indigo-800 dark:text-indigo-300 rounded-full text-sm font-medium">
            Version 1.0.0
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
            <p className="text-sm font-medium text-gray-900 dark:text-white mb-1">Features</p>
            <ul className="text-sm text-gray-500 dark:text-gray-400 space-y-1">
              <li>• Service status monitoring</li>
              <li>• Dual authentication (Basic + SSO)</li>
              <li>• Role-based access control</li>
              <li>• User management</li>
            </ul>
          </div>

          <div className="p-4 border border-gray-200 dark:border-gray-700 rounded-lg">
            <p className="text-sm font-medium text-gray-900 dark:text-white mb-1">Support</p>
            <ul className="text-sm text-gray-500 dark:text-gray-400 space-y-1">
              <li>• Documentation available</li>
              <li>• Contact your administrator</li>
              <li>• GitHub repository</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
