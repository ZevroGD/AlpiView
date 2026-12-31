# the demo is the app's own files plus demo.js, so it never drifts from the real thing
set -e
rm -rf _site && mkdir -p _site/demo
cp site/index.html _site/
cp app/src/main/assets/* _site/demo/
cp site/demo.js site/tour.js _site/demo/
sed -i 's|<meta charset="utf-8">|<meta charset="utf-8"><script src="demo.js"></script><script src="tour.js"></script>|' _site/demo/index.html
