/** @type {import('next').NextConfig} */
const nextConfig = {
  // Ensure Edge Runtime compatibility
  eslint: {
    // Warning: This allows production builds to successfully complete even if
    // your project has ESLint errors.
    ignoreDuringBuilds: true,
  },
  webpack: (config, { isServer, webpack }) => {
    // Completely exclude jsonwebtoken and jws from bundling
    config.resolve.alias = {
      ...config.resolve.alias,
      'jsonwebtoken': false,
      'jws': false,
    };
    
    // Use webpack.IgnorePlugin to completely ignore these modules
    config.plugins.push(
      new webpack.IgnorePlugin({
        resourceRegExp: /^jsonwebtoken$/,
      }),
      new webpack.IgnorePlugin({
        resourceRegExp: /^jws$/,
      })
    );
    
    return config;
  },
};

export default nextConfig;
