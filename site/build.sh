# the demo is the app's own files plus demo.js, so it never drifts from the real thing
set -e
rm -rf _site && mkdir -p _site/demo
cp site/index.html _site/
cp app/src/main/assets/* _site/demo/
cp site/demo.js site/tour.js _site/demo/
if [ -n "$DAY" ]; then cp "$DAY" _site/demo/day.js; # the map services sometimes refuse shared build machines, then the published copy of the day is reused
else node site/bake.js _site/demo/day.js || { curl -sSf --retry 3 https://zevrogd.github.io/AlpiView/demo/day.js -o _site/demo/day.js && grep -q '^window.DAY=' _site/demo/day.js; }; fi
sed -i 's|<meta charset="utf-8">|<meta charset="utf-8"><script src="day.js"></script><script src="demo.js"></script><script src="tour.js"></script>|' _site/demo/index.html
V=${CF_PAGES_COMMIT_SHA:-${GITHUB_SHA:-local}}
sed -i "s|demo/index.html\"|demo/index.html?v=$V\"|" _site/index.html
sed -i -E "s#(src|href)=\"([a-z]+\.(js|css))\"#\1=\"\2?v=$V\"#g" _site/demo/index.html
