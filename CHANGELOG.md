# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - 2026-05-11

### Added
- Initial release of VA Stack privacy layer demo
- 5-tier privacy system (MAXIMUM, HIGH, MEDIUM, STANDARD, LOW)
- Automatic sensitivity detection with 11 categories
- 7 privacy personas with auto-detection
- Synthetic PII substitution
- Watermarking with steganographic encoding
- Interactive demo UI with 6 sample requests
- Comprehensive documentation (README, SECURITY, CONTRIBUTING)
- Input validation and error handling
- JSDoc comments for all public APIs
- Test suite with Jest and React Testing Library
- Rate limiting hook for client-side throttling
- Performance monitoring utilities
- Privacy-respecting analytics
- Accessibility improvements (ARIA labels, keyboard navigation)
- VS Code configuration and recommended extensions
- ESLint and Prettier configuration

### Security
- Input validation (max 10K chars for request, 100K for data)
- Error handling with try-catch blocks
- Security documentation and vulnerability reporting process
- Watermark privacy warnings

### Fixed
- Critical regex escape bug in synthetic substitution
- Type safety improvements
- Magic numbers extracted to constants

### Documentation
- Comprehensive README with API reference
- Security policy (SECURITY.md)
- Contribution guidelines (CONTRIBUTING.md)
- MIT License
- Environment variable template (.env.example)
- JSDoc comments for all public functions

### Performance
- Memoization hooks for expensive computations
- Performance monitoring utilities
- Optimized bundle size (245 KB total)

### Accessibility
- ARIA labels and roles
- Keyboard navigation support
- Skip to content link
- Focus visible styles
- Screen reader announcements

## [Unreleased]

### Planned
- Integration with actual local LLM (llama.cpp)
- Real split learning backend
- TEE support (AWS Nitro, Azure Confidential)
- Differential privacy library integration
- Server-side rate limiting
- User authentication
- Mobile app (React Native)
- Browser extension
- API service
- Enterprise features (SSO, audit logs)

---

**Note:** This is a demonstration/proof-of-concept. Privacy methods are simulated.
For production use, integrate actual privacy implementations.
