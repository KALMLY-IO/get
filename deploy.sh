#!/bin/sh
# Copies the buyer versions into this folder and pushes them to the public web address.
# Run after changing a planner:  sh deploy.sh
set -e
cd "$(dirname "$0")"
python3 ../planner-product/build.py >/dev/null
mkdir -p planner-berry planner-cream tennis-tracker
put(){ python3 - "$1" "$2" <<'PY'
import sys
s=open(sys.argv[1]).read()
tag='<meta name="robots" content="noindex,nofollow">'
if tag not in s: s=s.replace('<meta charset="utf-8">','<meta charset="utf-8">\n'+tag,1)
assert tag in s
open(sys.argv[2],'w').write(s)
PY
}
put ../planner-product/index.html planner-berry/index.html
put ../planner-product/soft.html planner-cream/index.html
put ../tennis-tracker/index.html tennis-tracker/index.html
# the new planners (made in the Claude app, copies kept in src-new/)
mkdir -p life-planner tennis-planner health-planner
put src-new/life/index.html life-planner/index.html
put src-new/tennis/index.html tennis-planner/index.html
put src-new/health/index.html health-planner/index.html
cp src-new/tennis/base.js tennis-planner/base.js
cp src-new/health/base.js health-planner/base.js
touch .nojekyll
cp home.html index.html
git add -A
git commit -qm "update pages" || echo "nothing changed"
GH_TOKEN=$(gh auth token -u WOGOCocktailWalk) git -c credential.helper= -c "credential.https://github.com.helper=!f(){ echo username=x-access-token; echo password=$(gh auth token -u WOGOCocktailWalk); };f" push -q origin main
echo pushed
