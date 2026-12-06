package com.chesscito.learn;

import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.net.URI;
import java.net.URISyntaxException;
import java.util.Collections;
import java.util.List;

@CapacitorPlugin(name = "ChesscitoAuth")
public class ChesscitoAuthPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        Uri url = approvedAuthorizationUrl(call.getString("url"), getContext().getPackageName());
        if (url == null) {
            call.reject("Unsupported authorization URL.");
            return;
        }

        getActivity().runOnUiThread(() -> {
            Intent intent = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE);
            try {
                getActivity().startActivity(intent);
                call.resolve();
            } catch (ActivityNotFoundException | SecurityException ignored) {
                call.reject("No browser is available to open authorization.");
            }
        });
    }

    static boolean isCallback(Uri uri, String scheme) {
        return scheme.equals(uri.getScheme())
            && "auth".equals(uri.getEncodedAuthority())
            && "/callback".equals(uri.getEncodedPath())
            && hasFlowIdentifier(uri)
            && hasSafeCallbackFragment(uri);
    }

    private static boolean hasSafeCallbackFragment(Uri uri) {
        String fragment = uri.getEncodedFragment();
        if (fragment == null) return true;

        // GoTrue can repeat an error in a legacy fragment. Exchange codes
        // and provider tokens must never be accepted through that fragment.
        List<String> errors = uri.getQueryParameters("error");
        List<String> errorCodes = uri.getQueryParameters("error_code");
        if (!uri.getQueryParameters("code").isEmpty()
            || errors.size() > 1
            || errorCodes.size() > 1
            || (errors.isEmpty() && errorCodes.isEmpty())) {
            return false;
        }
        for (String parameter : fragment.split("&")) {
            if (parameter.isEmpty()) continue;
            int separator = parameter.indexOf('=');
            String key = Uri.decode(separator < 0 ? parameter : parameter.substring(0, separator));
            if (!"error".equals(key) && !"error_code".equals(key)
                && !"error_description".equals(key) && !"sb".equals(key)) {
                return false;
            }
        }
        return true;
    }

    private static Uri approvedAuthorizationUrl(String raw, String scheme) {
        URI endpoint = httpsEndpoint(raw);
        if (endpoint == null) return null;

        Uri url = Uri.parse(endpoint.toASCIIString());
        if (isSupabaseHost(endpoint) && "/auth/v1/authorize".equals(endpoint.getRawPath())) {
            List<String> redirects = url.getQueryParameters("redirect_to");
            if (redirects.size() != 1) return null;
            Uri redirect = Uri.parse(redirects.get(0));
            return isCallback(redirect, scheme) && redirect.getEncodedFragment() == null
                && redirect.getQueryParameterNames().equals(Collections.singleton("flow"))
                ? url
                : null;
        }
        if ("accounts.google.com".equals(endpoint.getHost()) && isGoogleOAuthPath(endpoint.getRawPath())) {
            List<String> redirects = url.getQueryParameters("redirect_uri");
            if (redirects.size() != 1) return null;
            URI redirect = httpsEndpoint(redirects.get(0));
            if (redirect != null && isSupabaseHost(redirect) && "/auth/v1/callback".equals(redirect.getRawPath())) {
                return url;
            }
        }
        return null;
    }

    private static boolean hasFlowIdentifier(Uri url) {
        List<String> flows = url.getQueryParameters("flow");
        return flows.size() == 1 && flows.get(0).matches("[a-f0-9]{32}");
    }

    private static URI httpsEndpoint(String raw) {
        if (raw == null) return null;
        try {
            URI endpoint = new URI(raw);
            if ("https".equals(endpoint.getScheme())
                && endpoint.getHost() != null
                && endpoint.getRawUserInfo() == null
                && endpoint.getRawFragment() == null
                && (endpoint.getPort() == -1 || endpoint.getPort() == 443)) {
                return endpoint;
            }
        } catch (URISyntaxException ignored) {
            // The URL can contain authorization parameters. Never include it in an error.
        }
        return null;
    }

    private static boolean isSupabaseHost(URI endpoint) {
        return endpoint.getHost().endsWith(".supabase.co");
    }

    private static boolean isGoogleOAuthPath(String path) {
        return "/o/oauth2/v2/auth".equals(path) || "/o/oauth2/auth".equals(path);
    }
}
