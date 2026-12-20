#!/usr/bin/env sh
# Push only the backend/ folder to the Hugging Face Space remote named "space".
# One-time setup:  git remote add space https://huggingface.co/spaces/<user>/<space>
set -e
cd "$(git rev-parse --show-toplevel)"
git subtree push --prefix backend space main
