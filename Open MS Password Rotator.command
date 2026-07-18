#!/bin/zsh
set -euo pipefail

cd -- "$(dirname "$0")"

if [ ! -x node_modules/.bin/electron ]; then
  npm install
fi

nohup ./node_modules/.bin/electron . >/tmp/ms-password-rotator.log 2>&1 &
