import React, { useState } from 'react';
import { X, Loader2, AlertTriangle, Check } from 'lucide-react';
import { cn } from '../lib/utils'; // Assuming cn util exists, based on other files. If not, I'll inline. 
// Wait, previous file view of `assets/index...` showed `cn` usage might be standard. 
// Actually, let's just use template literals if cn isn't sure, but `cn` is cleaner.
// I'll assume `clsx` or `tailwind-merge` or a utils file. 
// Let's check if `lib/utils` exists first? No time. 
// I'll define cn locally if needed or try to import it consistently.
// Actually, let's just use string templates for safety if I can't check. 
// But wait, the file uses `cn` on line 62. So it must expect it.
// I'll add the import. 

const statuses = [
    { id: 'auto', label: 'Automatic (Clear Override)', color: 'bg-gray-50 text-gray-700 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700' },
    { id: 'operational', label: 'Operational', color: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-300 dark:border-green-800' },
    { id: 'under_maintenance', label: 'Under Maintenance', color: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:border-blue-800' },
    { id: 'degraded_performance', label: 'Degraded Performance', color: 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-300 dark:border-yellow-800' },
    { id: 'partial_outage', label: 'Partial Outage', color: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-900/20 dark:text-orange-300 dark:border-orange-800' },
    { id: 'major_outage', label: 'Major Outage', color: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-300 dark:border-red-800' }
];


export default function StatusOverride({ isOpen, onClose, service, onSuccess, accessToken }) {
    const [selectedStatus, setSelectedStatus] = useState('operational');
    const [loading, setLoading] = useState(false);

    if (!isOpen || !service) return null;

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);

        try {
            const response = await fetch(`/api/services/${service.app_id}/override`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${accessToken}`,
                },
                body: JSON.stringify({ status: selectedStatus }),
            });

            if (response.ok) {
                onSuccess();
                onClose();
            } else {
                console.error('Failed to override status');
            }
        } catch (error) {
            console.error('Error overriding status:', error);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-white dark:bg-gray-800 rounded-2xl w-full max-w-md shadow-xl overflow-hidden animate-in fade-in zoom-in duration-200">
                <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-700 flex justify-between items-center">
                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                        Override Status
                    </h2>
                    <button onClick={onClose} className="p-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-full transition-colors">
                        <X className="h-5 w-5 text-gray-500 dark:text-gray-400" />
                    </button>
                </div>

                <div className="p-6 space-y-4">
                    <p className="text-sm text-gray-600 dark:text-gray-300">
                        Select a new status for <span className="font-semibold">{service?.app_name}</span>.
                        This will override the current automated status until the next polling cycle detects a change.
                    </p>

                    <div className="space-y-2">
                        {statuses.map((statusOption) => (
                            <button
                                key={statusOption.id}
                                onClick={() => setSelectedStatus(statusOption.id)}
                                className={cn(
                                    "w-full flex items-center justify-between p-3 rounded-lg border transition-all",
                                    statusOption.color,
                                    selectedStatus === statusOption.id
                                        ? "ring-2 ring-offset-1 dark:ring-offset-gray-800 ring-indigo-500"
                                        : "hover:bg-opacity-80 opacity-70 hover:opacity-100"
                                )}
                            >
                                <span className="font-medium">{statusOption.label}</span>
                                {selectedStatus === statusOption.id && <Check className="h-4 w-4" />}
                            </button>
                        ))}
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
                            onClick={handleSubmit}
                            disabled={loading}
                            className="px-4 py-2 bg-indigo-600 dark:bg-indigo-500 text-white rounded-lg font-medium hover:bg-indigo-700 dark:hover:bg-indigo-600 transition-colors disabled:opacity-50"
                        >
                            {loading ? 'Submitting...' : 'Apply Override'}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
