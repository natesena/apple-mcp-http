#!/bin/bash
echo "=== SSE Module Verification ==="
echo ""
echo "1. Checking file structure..."
test -f src/sse/sse-stream.ts && echo "✅ sse-stream.ts" || echo "❌ sse-stream.ts MISSING"
test -f src/sse/types.ts && echo "✅ types.ts" || echo "❌ types.ts MISSING"
test -f src/sse/index.ts && echo "✅ index.ts" || echo "❌ index.ts MISSING"
test -f src/sse/README.md && echo "✅ README.md" || echo "❌ README.md MISSING"
test -f src/sse/example.ts && echo "✅ example.ts" || echo "❌ example.ts MISSING"
test -f src/sse/IMPLEMENTATION.md && echo "✅ IMPLEMENTATION.md" || echo "❌ IMPLEMENTATION.md MISSING"

echo ""
echo "2. Checking TypeScript compilation..."
npx tsc --noEmit --skipLibCheck src/sse/sse-stream.ts src/sse/types.ts src/sse/index.ts 2>&1 && echo "✅ Type checking passed" || echo "❌ Type checking failed"

echo ""
echo "3. Checking dependencies..."
npm list better-sse 2>/dev/null | grep better-sse && echo "✅ better-sse installed" || echo "❌ better-sse NOT installed"

echo ""
echo "4. File statistics..."
echo "Total lines: $(cat src/sse/*.ts src/sse/*.md 2>/dev/null | wc -l | tr -d ' ')"
echo "TypeScript files: $(ls src/sse/*.ts 2>/dev/null | wc -l | tr -d ' ')"
echo "Documentation files: $(ls src/sse/*.md 2>/dev/null | wc -l | tr -d ' ')"

echo ""
echo "=== Verification Complete ==="
