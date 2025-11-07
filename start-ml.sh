#!/bin/bash

echo "🚀 Starting CV Analyzer ML Service..."
echo ""

# Check if Python is installed
if ! command -v python3 &> /dev/null; then
    echo "❌ Python 3 is not installed. Please install Python 3.8 or higher."
    exit 1
fi

echo "✅ Python found: $(python3 --version)"
echo ""

# Check if requirements are installed
echo "📦 Installing Python dependencies..."
pip3 install -r backend/requirements.txt --quiet

if [ $? -ne 0 ]; then
    echo "❌ Failed to install dependencies"
    exit 1
fi

echo "✅ Dependencies installed"
echo ""

# Start ML service
echo "🤖 Starting ML service on port 8000..."
echo ""
cd ml-service && python3 app.py
