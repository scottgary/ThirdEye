import React, { useEffect } from 'react';
import { useOktaAuth } from '@okta/okta-react';
import { Loader2 } from 'lucide-react';

export default function Login() {
    const { oktaAuth, authState } = useOktaAuth();

    useEffect(() => {
        if (authState && !authState.isAuthenticated) {
            oktaAuth.signInWithRedirect();
        }
    }, [oktaAuth, authState]);

    return (
        <div className="flex h-screen items-center justify-center bg-gray-50">
            <div className="flex flex-col items-center gap-4">
                <Loader2 className="h-10 w-10 animate-spin text-blue-600" />
                <h2 className="text-xl font-semibold text-gray-700">Redirecting to Login...</h2>
                <p className="text-sm text-gray-500">Please wait while we connect to Okta.</p>
            </div>
        </div>
    );
}
