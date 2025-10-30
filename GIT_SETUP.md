# Git Setup and Push Instructions

Run these commands in your WSL terminal:

## Step 1: Initialize Git Repository
```bash
cd /mnt/c/Users/satog/OneDrive/Desktop/ebbapp
git init
```

## Step 2: Add All Files
```bash
git add .
```

## Step 3: Create Initial Commit
```bash
git commit -m "Initial commit: EBBApp platform with satellite system integration"
```

## Step 4: Create GitHub Repository
You'll need to create the repository on GitHub first. You can:
- Go to https://github.com/new
- Or use GitHub CLI: `gh repo create ebbapp --public` (if you have gh installed)

## Step 5: Add Remote and Push
```bash
# Replace YOUR_USERNAME with your GitHub username
git remote add origin https://github.com/YOUR_USERNAME/ebbapp.git
git branch -M main
git push -u origin main
```

## Alternative: Using SSH (if you have SSH keys set up)
```bash
git remote add origin git@github.com:YOUR_USERNAME/ebbapp.git
git branch -M main
git push -u origin main
```

## Notes:
- Make sure you have git configured:
  ```bash
  git config --global user.name "Your Name"
  git config --global user.email "your.email@example.com"
  ```
- If you get authentication errors, you may need to use a Personal Access Token
- Files in .gitignore will not be uploaded (node_modules, .env files, etc.)

