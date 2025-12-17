import React from 'react';
import { cn } from '../lib/utils';
import { Edit2, ShieldAlert, Trash2, Folder, ExternalLink } from 'lucide-react';

export default function ServiceCard({ service, onEdit, onDelete, onOverride, onClick }) {
    const isGroup = service.is_group === 1;

    const getStatusColor = (status) => {
        switch (status) {
            case 'operational': return 'bg-green-100 text-green-800 border-green-200 dark:bg-green-900/30 dark:text-green-300 dark:border-green-800';
            case 'under_maintenance': return 'bg-blue-100 text-blue-800 border-blue-200 dark:bg-blue-900/30 dark:text-blue-300 dark:border-blue-800';
            case 'degraded_performance': return 'bg-yellow-100 text-yellow-800 border-yellow-200 dark:bg-yellow-900/30 dark:text-yellow-300 dark:border-yellow-800';
            case 'partial_outage': return 'bg-orange-100 text-orange-800 border-orange-200 dark:bg-orange-900/30 dark:text-orange-300 dark:border-orange-800';
            case 'major_outage': return 'bg-red-100 text-red-800 border-red-200 dark:bg-red-900/30 dark:text-red-300 dark:border-red-800';
            default: return 'bg-gray-100 text-gray-800 border-gray-200 dark:bg-gray-800 dark:text-gray-300 dark:border-gray-700';
        }
    };

    return (
        <div
            onClick={() => isGroup && onClick && onClick(service)}
            className={cn(
                "bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 shadow-sm transition-all p-5 flex flex-col gap-4 group relative overflow-hidden",
                isGroup && "cursor-pointer hover:shadow-md hover:border-indigo-300 dark:hover:border-indigo-700"
            )}
        >
            {isGroup && (
                <div className="absolute top-0 right-0 p-2 opacity-5">
                    <Folder className="w-24 h-24" />
                </div>
            )}

            <div className="flex justify-between items-start z-10">
                <div className="flex items-start gap-3">
                    {isGroup && (
                        <div className="p-2 bg-indigo-50 dark:bg-indigo-900/20 rounded-lg text-indigo-600 dark:text-indigo-400">
                            <Folder className="h-6 w-6" />
                        </div>
                    )}
                    <div>
                        <h3 className="font-semibold text-gray-900 dark:text-white group-hover:text-indigo-600 dark:group-hover:text-indigo-400 transition-colors flex items-center gap-2">
                            {service.app_name}
                            {service.public_page && !isGroup && (
                                <a
                                    href={service.public_page}
                                    target="_blank"
                                    rel="noreferrer"
                                    onClick={(e) => e.stopPropagation()}
                                    className="text-gray-400 hover:text-indigo-500"
                                >
                                    <ExternalLink className="h-3 w-3" />
                                </a>
                            )}
                        </h3>
                        {service.last_incident && (
                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                                Last incident: {new Date(service.last_incident).toLocaleDateString()}
                            </p>
                        )}
                        {isGroup && (
                            <p className="text-xs text-indigo-600 dark:text-indigo-400 mt-1 font-medium">
                                Click to view services
                            </p>
                        )}
                    </div>
                </div>
                <div className={cn("px-2.5 py-0.5 rounded-full text-xs font-medium border capitalize whitespace-nowrap", getStatusColor(service.app_status))}>
                    {service.app_status.replace('_', ' ')}
                </div>
            </div>

            <div className="mt-auto pt-4 border-t border-gray-100 dark:border-gray-700 flex justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity z-10">
                {!isGroup && (
                    <button
                        onClick={(e) => { e.stopPropagation(); onOverride(service); }}
                        className="p-2 text-gray-500 dark:text-gray-400 hover:text-orange-600 dark:hover:text-orange-400 hover:bg-orange-50 dark:hover:bg-orange-900/20 rounded-lg text-xs flex items-center gap-1"
                        title="Force Status Override"
                    >
                        <ShieldAlert className="h-4 w-4" />
                    </button>
                )}
                <button
                    onClick={(e) => { e.stopPropagation(); onEdit(service); }}
                    className="p-2 text-gray-500 dark:text-gray-400 hover:text-indigo-600 dark:hover:text-indigo-400 hover:bg-indigo-50 dark:hover:bg-indigo-900/20 rounded-lg"
                    title="Edit Service"
                >
                    <Edit2 className="h-4 w-4" />
                </button>
                <button
                    onClick={(e) => { e.stopPropagation(); onDelete(service.app_id); }}
                    className="p-2 text-gray-500 dark:text-gray-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg"
                    title="Delete Service"
                >
                    <Trash2 className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}
