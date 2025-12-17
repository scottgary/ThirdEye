import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    Search, Plus, RefreshCw, LogOut,
    Moon, Sun, ChevronLeft, Folder, Menu, Settings, Key, User
} from 'lucide-react';
import ServiceModal from './components/ServiceModal';
import StatusOverride from './components/StatusOverride';
import ServiceCard from './components/ServiceCard';
import { useTheme } from './context/ThemeContext';
import { useAuth } from './context/AuthContext';
import { cn } from './lib/utils';

export default function Dashboard() {
    const navigate = useNavigate();
    const { user, token, authType, logout } = useAuth();
    const { theme, toggleTheme } = useTheme();
    const [menuOpen, setMenuOpen] = useState(false);
    const [services, setServices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isOverrideOpen, setIsOverrideOpen] = useState(false);
    const [selectedService, setSelectedService] = useState(null);
    const [refreshing, setRefreshing] = useState(false);
    const [currentGroup, setCurrentGroup] = useState(null);

    useEffect(() => {
        fetchServices();
    }, []);

    const fetchServices = async () => {
        setRefreshing(true);
        try {
            const response = await fetch('/api/services', {
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            if (response.ok) {
                const data = await response.json();
                setServices(data);
            }
        } catch (error) {
            console.error('Error fetching services:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    const handleDelete = async (id) => {
        if (!confirm('Are you sure you want to delete this service?')) return;
        try {
            await fetch(`/api/services/${id}`, {
                method: 'DELETE',
                headers: {
                    Authorization: `Bearer ${token}`,
                },
            });
            // If we deleted the current group, go back to root
            if (currentGroup && currentGroup.app_id === id) {
                setCurrentGroup(null);
            }
            fetchServices();
        } catch (error) {
            console.error('Error deleting service:', error);
        }
    };

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    // Filter services based on search and current group
    const filteredServices = services.filter(service => {
        const matchesSearch = service.app_name.toLowerCase().includes(search.toLowerCase());

        if (search) {
            return matchesSearch;
        }

        if (currentGroup) {
            return service.group_id === currentGroup.app_id;
        } else {
            return !service.group_id;
        }
    });

    const handleServiceClick = (service) => {
        if (service.is_group === 1) {
            setCurrentGroup(service);
            setSearch('');
        }
    };

    const handleBack = () => {
        setCurrentGroup(null);
    };

    if (loading) return <div className="p-10 text-center dark:text-gray-300">Loading services...</div>;

    // Check permissions for UI elements
    const canCreateServices = ['editor', 'admin', 'superadmin'].includes(user?.role);
    const canDeleteServices = ['admin', 'superadmin'].includes(user?.role);

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-900 transition-colors duration-200">
            {/* Header */}
            <header className="bg-white dark:bg-gray-800 border-b border-gray-200 dark:border-gray-700 sticky top-0 z-10 transition-colors duration-200">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <img
                            src="/icon.png"
                            alt="ThirdEye Logo"
                            className="h-8 w-8 object-contain"
                        />
                        <h1 className="text-xl font-bold text-gray-900 dark:text-white">ThirdEye Admin</h1>
                    </div>
                    <div className="flex items-center gap-4">
                        <span className="text-xs text-gray-500 dark:text-gray-400 hidden sm:inline-block">
                            {user?.email}
                        </span>

                        <button
                            onClick={toggleTheme}
                            className="p-2 text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
                            title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
                        >
                            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
                        </button>

                        {/* Hamburger Menu */}
                        <div className="relative">
                            <button
                                onClick={() => setMenuOpen(!menuOpen)}
                                className="p-2 text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors"
                                title="Menu"
                            >
                                <Menu className="h-5 w-5" />
                            </button>

                            {/* Dropdown Menu */}
                            {menuOpen && (
                                <>
                                    <div
                                        className="fixed inset-0 z-10"
                                        onClick={() => setMenuOpen(false)}
                                    />
                                    <div className="absolute right-0 mt-2 w-56 bg-white dark:bg-gray-800 rounded-lg shadow-lg border border-gray-200 dark:border-gray-700 py-1 z-20">
                                        <div className="px-4 py-3 border-b border-gray-200 dark:border-gray-700">
                                            <p className="text-sm font-medium text-gray-900 dark:text-white">
                                                {user?.email}
                                            </p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 capitalize">
                                                {user?.role} • {authType}
                                            </p>
                                        </div>

                                        {['admin', 'superadmin'].includes(user?.role) && (
                                            <button
                                                onClick={() => {
                                                    navigate('/settings');
                                                    setMenuOpen(false);
                                                }}
                                                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                                            >
                                                <Settings className="h-4 w-4" />
                                                Settings
                                            </button>
                                        )}

                                        {authType === 'session' && (
                                            <button
                                                onClick={() => {
                                                    navigate('/change-password');
                                                    setMenuOpen(false);
                                                }}
                                                className="w-full flex items-center gap-3 px-4 py-2 text-sm text-gray-700 dark:text-gray-200 hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors"
                                            >
                                                <Key className="h-4 w-4" />
                                                Change Password
                                            </button>
                                        )}

                                        <div className="border-t border-gray-200 dark:border-gray-700 my-1" />

                                        <button
                                            onClick={handleLogout}
                                            className="w-full flex items-center gap-3 px-4 py-2 text-sm text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 transition-colors"
                                        >
                                            <LogOut className="h-4 w-4" />
                                            Logout
                                        </button>
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                {/* Actions Bar */}
                <div className="flex flex-col sm:flex-row gap-4 mb-8 justify-between items-start sm:items-center">
                    <div className="flex items-center gap-4 w-full sm:w-auto">
                        {currentGroup && (
                            <button
                                onClick={handleBack}
                                className="p-2 text-gray-500 hover:text-indigo-600 dark:text-gray-400 dark:hover:text-indigo-400 hover:bg-white dark:hover:bg-gray-800 rounded-full transition-all"
                            >
                                <ChevronLeft className="h-6 w-6" />
                            </button>
                        )}
                        <div className="relative w-full sm:w-96">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                            <input
                                type="text"
                                placeholder={currentGroup ? `Search in ${currentGroup.app_name}...` : "Search services..."}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-700 rounded-lg focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none transition-all
                                           bg-white dark:bg-gray-800 text-gray-900 dark:text-white placeholder-gray-400"
                            />
                        </div>
                    </div>

                    <div className="flex gap-2 w-full sm:w-auto">
                        <button
                            onClick={fetchServices}
                            className={cn(
                                "p-2 text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700 transition-all",
                                refreshing && "animate-spin"
                            )}
                        >
                            <RefreshCw className="h-5 w-5" />
                        </button>
                        {canCreateServices && (
                            <button
                                onClick={() => { setSelectedService(null); setIsModalOpen(true); }}
                                className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 transition-all shadow-sm"
                            >
                                <Plus className="h-4 w-4" />
                                <span>Add Service</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Breadcrumbs / Title */}
                {currentGroup && (
                    <div className="mb-6 flex items-center gap-2 text-lg font-semibold text-gray-800 dark:text-white">
                        <Folder className="h-5 w-5 text-indigo-500" />
                        <span>{currentGroup.app_name}</span>
                        <span className="text-gray-400 text-sm font-normal ml-2">({filteredServices.length} services)</span>
                    </div>
                )}

                {/* Services Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {filteredServices.map(service => (
                        <ServiceCard
                            key={service.app_id}
                            service={service}
                            onEdit={canCreateServices ? (s) => { setSelectedService(s); setIsModalOpen(true); } : null}
                            onDelete={canDeleteServices ? (id) => handleDelete(id) : null}
                            onOverride={canCreateServices ? (s) => { setSelectedService(s); setIsOverrideOpen(true); } : null}
                            onClick={handleServiceClick}
                        />
                    ))}
                    {filteredServices.length === 0 && !loading && (
                        <div className="col-span-full text-center py-10 text-gray-500 dark:text-gray-400">
                            {search ? 'No services found matching your search.' : 'No services found in this group.'}
                        </div>
                    )}
                </div>
            </main>

            {/* Modals */}
            {isModalOpen && (
                <ServiceModal
                    isOpen={isModalOpen}
                    onClose={() => setIsModalOpen(false)}
                    service={selectedService}
                    onSuccess={fetchServices}
                    accessToken={token}
                />
            )}

            {isOverrideOpen && (
                <StatusOverride
                    isOpen={isOverrideOpen}
                    onClose={() => setIsOverrideOpen(false)}
                    service={selectedService}
                    onSuccess={fetchServices}
                    accessToken={token}
                />
            )}
        </div>
    );
}
