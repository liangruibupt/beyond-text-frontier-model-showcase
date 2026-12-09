(() => {
  const { tram, comfort, track, stations } = window.__showcase;
  const header = document.querySelector('header');
  header.innerHTML = `<small>下一站</small><h1>芒果潮站</h1>
    <p>小费 <b id="tips"></b>　连击 <b id="streak"></b></p>`;
  const panel = document.createElement('section');
  panel.className = 'ride';
  panel.innerHTML = `<div class="stations"><span>盐光总站</span><span class="line">
    <progress id="comfort" aria-label="乘坐舒适度" max="100"></progress><i id="position"></i>
    </span><span>芒果潮站</span></div>
    <div class="readings"><span>舒适度 <b id="rating"></b></span><span id="aboard"></span><span id="road"></span></div>
    <div role="status" id="notice"></div>`;
  const footer = document.querySelector('footer');
  footer.before(panel);
  const speed = document.querySelector('#speed');
  const gauge = document.createElement('div');
  speed.before(gauge);
  gauge.append(speed);
  gauge.insertAdjacentHTML('beforeend', '<progress id="pace" aria-label="车速" max="72"></progress>');
  const byId = id => document.getElementById(id);
  const tips = byId('tips'), streak = byId('streak'), rating = byId('rating'), road = byId('road');
  const meter = byId('comfort'), position = byId('position'), pace = byId('pace'), notice = byId('notice');
  function write(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }
  const aboard = byId('aboard'), destination = header.querySelector('h1');
  function draw() {
    write(tips, String(comfort.tips));
    write(streak, '×' + comfort.streak);
    write(rating, String(Math.round(comfort.comfort)));
    write(road, comfort.road === 'Steady' ? '平稳 · Steady' : '侧风 · Crosswind');
    write(destination, stations.direction === 1 ? '芒果潮站' : '盐光总站');
    write(aboard, '乘客 ' + stations.aboard + '/16');
    write(notice, stations.caption || comfort.message);
    meter.value = comfort.comfort;
    position.style.left = (100 * tram.distance / track.length) + '%';
    pace.value = tram.speedKmh;
  }
  draw();
  window.CloudTramGame.registerSystem(draw);
})();
