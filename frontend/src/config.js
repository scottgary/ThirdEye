export default {
    oidc: {
        issuer: import.meta.env.VITE_OKTA_ISSUER || 'https://{yourOktaDomain}/oauth2/default',
        clientId: import.meta.env.VITE_OKTA_CLIENT_ID || '{clientId}',
        scopes: ['openid', 'profile', 'email'],
        redirectUri: window.location.origin + '/login/callback',
        pkce: true,
    },
};
