import type { NextConfig } from "next";

const isDevelopment = process.env.NODE_ENV !== "production";
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

function getOptionalOrigin(value: string | undefined): string {
	if (!value) {
		return "";
	}

	try {
		return new URL(value).origin;
	} catch {
		return "";
	}
}

const supabaseOrigin = getOptionalOrigin(supabaseUrl);

const securityHeaders = [
	{
		key: "Strict-Transport-Security",
		value: "max-age=63072000; includeSubDomains; preload",
	},
	{
		key: "X-Frame-Options",
		value: "DENY",
	},
	{
		key: "X-Content-Type-Options",
		value: "nosniff",
	},
	{
		key: "Referrer-Policy",
		value: "strict-origin-when-cross-origin",
	},
	{
		key: "Permissions-Policy",
		value: "camera=(), microphone=(), geolocation=()",
	},
	{
		key: "Cross-Origin-Opener-Policy",
		value: "same-origin",
	},
	{
		key: "Cross-Origin-Embedder-Policy",
		value: "require-corp",
	},
	{
		key: "Cross-Origin-Resource-Policy",
		value: "same-origin",
	},
	{
		key: "Content-Security-Policy",
		value: [
			"default-src 'self'",
			"base-uri 'self'",
			"form-action 'self'",
			"object-src 'none'",
			"frame-ancestors 'none'",
			"img-src 'self' data: https:",
			"font-src 'self' data:",
			"style-src 'self' 'unsafe-inline'",
			`script-src 'self' 'unsafe-inline'${isDevelopment ? " 'unsafe-eval'" : ""}`,
			["connect-src 'self'", supabaseOrigin].filter(Boolean).join(" "),
		].join("; "),
	},
];

const nextConfig: NextConfig = {
	allowedDevOrigins: ["127.0.0.1"],
	images: {
		qualities: [70, 75],
	},
	async headers() {
		return [
			{
				source: "/:path*",
				headers: securityHeaders,
			},
		];
	},
};

export default nextConfig;
