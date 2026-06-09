# Contributing to VA Stack

Thank you for your interest in contributing to VA Stack! This document provides guidelines and instructions for contributing.

## Code of Conduct

Be respectful, inclusive, and professional in all interactions.

## Getting Started

### Prerequisites

- Node.js 20+
- npm or yarn
- Git
- Code editor (VS Code recommended)

### Setup Development Environment

```bash
# Clone the repository
git clone <repository-url>
cd privacy-layer

# Install dependencies
npm install

# Run development server
npm run dev

# Open http://localhost:3000
```

## Development Workflow

### 1. Create a Branch

```bash
# Create a feature branch
git checkout -b feature/your-feature-name

# Or a bugfix branch
git checkout -b fix/bug-description
```

### 2. Make Changes

- Write clean, readable code
- Follow existing code style
- Add comments for complex logic
- Update documentation as needed

### 3. Test Your Changes

```bash
# Run linter
npm run lint

# Run tests (when implemented)
npm test

# Build to verify no errors
npm run build
```

### 4. Commit Changes

Use conventional commit messages:

```bash
# Format: <type>(<scope>): <description>

git commit -m "feat(privacy): add new sensitivity category"
git commit -m "fix(synthetic): correct regex escape bug"
git commit -m "docs(readme): update installation instructions"
git commit -m "test(privacy-layer): add unit tests for analyzeSensitivity"
```

**Commit Types:**
- `feat`: New feature
- `fix`: Bug fix
- `docs`: Documentation changes
- `style`: Code style changes (formatting, etc.)
- `refactor`: Code refactoring
- `test`: Adding or updating tests
- `chore`: Maintenance tasks

### 5. Push and Create Pull Request

```bash
# Push your branch
git push origin feature/your-feature-name

# Create a pull request on GitHub
```

## Code Style Guidelines

### TypeScript

- Use TypeScript strict mode
- Define explicit types for function parameters and return values
- Avoid `any` type unless absolutely necessary
- Use interfaces for object shapes
- Use type aliases for unions and primitives

```typescript
// Good
interface User {
  id: string;
  name: string;
  email: string;
}

function getUser(id: string): User | null {
  // ...
}

// Avoid
function getUser(id: any): any {
  // ...
}
```

### React Components

- Use functional components with hooks
- Use TypeScript for props
- Keep components focused and single-purpose
- Extract reusable logic into custom hooks

```typescript
// Good
interface ButtonProps {
  label: string;
  onClick: () => void;
  disabled?: boolean;
}

export function Button({ label, onClick, disabled = false }: ButtonProps) {
  return (
    <button onClick={onClick} disabled={disabled}>
      {label}
    </button>
  );
}
```

### File Organization

```
src/
├── app/              # Next.js app directory
├── components/       # React components
├── lib/              # Core logic and utilities
├── hooks/            # Custom React hooks (if needed)
├── types/            # Shared TypeScript types (if needed)
└── utils/            # Utility functions
```

### Naming Conventions

- **Files:** kebab-case (`privacy-layer.ts`, `build-roadmap.tsx`)
- **Components:** PascalCase (`PrivacyBadge`, `SensitivityMeter`)
- **Functions:** camelCase (`analyzeSensitivity`, `getPrivacyResult`)
- **Constants:** UPPER_SNAKE_CASE (`SENSITIVITY_THRESHOLDS`, `MAX_REQUEST_LENGTH`)
- **Types/Interfaces:** PascalCase (`PrivacyLevel`, `SensitivityAnalysis`)

## Documentation

### JSDoc Comments

Add JSDoc comments for all public functions:

```typescript
/**
 * Analyzes the sensitivity of input text and recommends a privacy level.
 * 
 * Uses keyword matching across 11 categories (medical, financial, legal, etc.)
 * with weighted scoring to determine sensitivity score (0-100).
 * 
 * @param request - The user's request/query text
 * @param data - Optional additional data to analyze
 * @returns Sensitivity analysis with score, keywords, and recommended level
 * 
 * @example
 * const analysis = analyzeSensitivity(
 *   "Analyze this patient record",
 *   "Patient ID: 12345, Diagnosis: Diabetes"
 * );
 * console.log(analysis.sensitivityScore); // 85
 * console.log(analysis.recommendedLevel); // "MAXIMUM"
 */
export function analyzeSensitivity(
  request: string,
  data?: string
): SensitivityAnalysis {
  // ...
}
```

### README Updates

Update README.md when:
- Adding new features
- Changing API
- Updating dependencies
- Modifying configuration

## Testing Guidelines

### Unit Tests

```typescript
// Example test structure (when tests are added)
describe("analyzeSensitivity", () => {
  it("should detect medical content", () => {
    const result = analyzeSensitivity(
      "Patient diagnosis",
      "Medical record data"
    );
    expect(result.category).toBe("medical");
    expect(result.recommendedLevel).toBe("MAXIMUM");
  });

  it("should handle empty input", () => {
    expect(() => analyzeSensitivity("")).toThrow();
  });
});
```

### Test Coverage Goals

- Core logic: 90%+ coverage
- Components: 80%+ coverage
- Utilities: 95%+ coverage

## Pull Request Guidelines

### PR Title

Use conventional commit format:

```
feat(privacy): add support for custom sensitivity categories
fix(synthetic): correct entity extraction for phone numbers
docs(readme): add API reference section
```

### PR Description

Include:

1. **What:** Brief description of changes
2. **Why:** Reason for the change
3. **How:** Technical approach (if complex)
4. **Testing:** How you tested the changes
5. **Screenshots:** For UI changes
6. **Breaking Changes:** If any

**Template:**

```markdown
## What
Added support for custom sensitivity categories

## Why
Users need to define domain-specific sensitivity rules

## How
- Added `CustomCategory` interface
- Extended `SENSITIVITY_KEYWORDS` to accept custom categories
- Updated `analyzeSensitivity` to merge custom categories

## Testing
- Added unit tests for custom categories
- Tested with medical and legal custom categories
- Verified backward compatibility

## Breaking Changes
None
```

### PR Checklist

Before submitting:

- [ ] Code follows style guidelines
- [ ] Self-review completed
- [ ] Comments added for complex logic
- [ ] Documentation updated
- [ ] Tests added/updated
- [ ] All tests pass
- [ ] No console errors or warnings
- [ ] Build succeeds
- [ ] Linter passes

## Review Process

1. **Automated Checks:** CI/CD runs linter, tests, build
2. **Code Review:** Maintainer reviews code
3. **Feedback:** Address review comments
4. **Approval:** Maintainer approves PR
5. **Merge:** PR merged to main branch

## Feature Requests

To request a feature:

1. Check existing issues first
2. Open a new issue with:
   - Clear description
   - Use case
   - Expected behavior
   - Proposed solution (optional)

## Bug Reports

To report a bug:

1. Check existing issues first
2. Open a new issue with:
   - Description of the bug
   - Steps to reproduce
   - Expected behavior
   - Actual behavior
   - Screenshots (if applicable)
   - Environment (OS, browser, Node version)

## Security Issues

**Do NOT open public issues for security vulnerabilities.**

Email security issues to: [your-security-email@example.com]

See [SECURITY.md](SECURITY.md) for details.

## Questions?

- Open a discussion on GitHub
- Check existing documentation
- Review closed issues

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

Thank you for contributing to VA Stack! 🎉
