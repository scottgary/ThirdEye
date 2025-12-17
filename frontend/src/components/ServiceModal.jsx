import React, { useState, useEffect } from 'react';
import { X } from 'lucide-react';

export default function ServiceModal({ isOpen, onClose, service, onSuccess, accessToken }) {
    const [formData, setFormData] = useState({
        app_name: '',
        url_public_page_home: '',
        polling_interval_seconds: 60,
        component_regex_pattern: '',
        url_status_page_rss: '',
        max_item_age_days: 2,
    });
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (service) {
            setFormData({
                app_name: service.app_name,
                url_public_page_home: service.url_public_page_home || '',
                polling_interval_seconds: service.polling_interval_seconds || 60,
                component_regex_pattern: service.component_regex_pattern || '',
                url_status_page_rss: service.url_status_page_rss || '',
                max_item_age_days: service.max_item_age_days || 2,
            });
        } else {
            setFormData({
                app_name: '',
                url_public_page_home: '',
                polling_interval_seconds: 60,
                component_regex_pattern: '',
                url_status_page_rss: '',
                max_item_age_days: 2,
            });
        }
    }, [service]);

    if (!isOpen) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        try {
            const url = service ? `/api/services/${service.app_id}` : '/api/services';
            const method = service ? 'PUT' : 'POST';

            // Ensure polling interval is a number
            const payload = {
                ...formData,
                polling_interval_seconds: parseInt(formData.polling_interval_seconds),
                max_item_age_days: parseInt(formData.max_item_age_days),
                // Only include app_id for updates (though backend params usually handle it)
            };

            const response = await fetch(url, {
                method,
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`,
                },
                body: JSON.stringify(payload),
            });

            if (response.ok) {
                onSuccess();
                onClose();
            } else {
                console.error('Failed to save service');
            }
        } catch (error) {
            console.error('Error saving service:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-lg shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                        {service ? 'Edit Service' : 'Add New Service'}
                    </h2>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors">
                        <X className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                    </button>
                </div>

                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Service Name
                        </label>
                        <input
                            type="text"
                            required
                            value={formData.app_name}
                            onChange={(e) => setFormData({ ...formData, app_name: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:bg-gray-700 dark:text-white"
                            placeholder="e.g. GitHub"
                        />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Polling Interval (sec)
                            </label>
                            <input
                                type="number"
                                required
                                value={formData.polling_interval_seconds}
                                onChange={(e) => setFormData({ ...formData, polling_interval_seconds: e.target.value })}
                                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:bg-gray-700 dark:text-white"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                                Max Item Age (days)
                            </label>
                            <input
                                type="number"
                                required
                                value={formData.max_item_age_days}
                                onChange={(e) => setFormData({ ...formData, max_item_age_days: e.target.value })}
                                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:bg-gray-700 dark:text-white"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            RSS Feed URL
                        </label>
                        <input
                            type="url"
                            required
                            value={formData.url_status_page_rss}
                            onChange={(e) => setFormData({ ...formData, url_status_page_rss: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:bg-gray-700 dark:text-white"
                            placeholder="https://status.github.com/api/status.json"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Public Status Page URL
                        </label>
                        <input
                            type="url"
                            value={formData.url_public_page_home}
                            onChange={(e) => setFormData({ ...formData, url_public_page_home: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:bg-gray-700 dark:text-white"
                            placeholder="https://www.githubstatus.com/"
                        />
                    </div>

                    <div>
                        <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">
                            Component Regex (Optional)
                        </label>
                        <input
                            type="text"
                            value={formData.component_regex_pattern}
                            onChange={(e) => setFormData({ ...formData, component_regex_pattern: e.target.value })}
                            className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg focus:ring-2 focus:ring-indigo-500 outline-none transition-all dark:bg-gray-700 dark:text-white"
                            placeholder="e.g. ^API"
                        />
                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Regex to filter relevant components from the feed.</p>
                    </div>

                    <div className="pt-4 flex justify-end gap-3">
                        <button
                            type="button"
                            onClick={onClose}
                            className="px-4 py-2 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg font-medium transition-colors"
                        >
                            Cancel
                        </button>
                        <button
                            type="submit"
                            disabled={loading}
                            className="px-4 py-2 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg font-medium hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors disabled:opacity-50"
                        >
                            {loading ? 'Saving...' : 'Save Service'}
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}
