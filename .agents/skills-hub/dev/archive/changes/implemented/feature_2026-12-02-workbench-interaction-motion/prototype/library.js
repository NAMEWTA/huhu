'use strict';

const photos = [
  {id:'jungle-coast', name:'岬角与海岸线', file:'岬角与海岸线.jpg', alt:'林间步道尽头的岩岸和蓝色大海', size:'187 KiB', note:'从步道旁的开口向海面取景，前景留下一段低矮的灌木。',position:'第一观察点'},
  {id:'watery-view', name:'隔水望岸', file:'隔水望岸.jpg', alt:'透过岸边枝条望向浅绿的海水', size:'155 KiB',note:'水面颜色由近岸的浅绿过渡到远处的蓝色，树枝恰好标出了观察的位置。',position:'第二观察点'},
  {id:'view-from-the-sky', name:'高处的水湾', file:'高处的水湾.jpg', alt:'从山坡俯瞰树林与远处水湾', size:'149 KiB',note:'沿小径走到高处回望，几处零散的取景点连成了完整的岸线。',position:'第三观察点'}
];
let photoOrigin = 'notes', activePhoto = null, sharedPhotoTransition = null, photoGeneration = 0;
function interruptPhoto() {
  ++photoGeneration;
  sharedPhotoTransition?.skipTransition(); sharedPhotoTransition = null;
  $$('[data-morph]').forEach(el => { el.style.removeProperty('view-transition-name'); delete el.dataset.morph; });
}
function tagPhoto(image) {
  if (image) { image.style.viewTransitionName = 'active-photo'; image.dataset.morph = ''; }
}
function photoSwap(from, update) {
  interruptPhoto();
  const generation = photoGeneration;
  if (!from?.complete || !from.naturalWidth || from.getBoundingClientRect().height < 1 || reduced() || !document.startViewTransition) { update(); return; }
  tagPhoto(from);
  const transition = document.startViewTransition(() => {
    if (generation !== photoGeneration) return;
    from.style.removeProperty('view-transition-name'); delete from.dataset.morph;
    tagPhoto(update());
  });
  sharedPhotoTransition = transition;
  transition.ready.catch(() => {});
  transition.finished.catch(() => {}).then(() => {
    if (generation === photoGeneration) interruptPhoto();
  });
}
function openPhoto(id, origin = 'notes') {
  const photo = photos.find(item => item.id === id);
  if (!photo) return;
  const from = origin === 'inbox' ? $('.photo-link img') : $('[data-photo="' + id + '"] img');
  photoSwap(from,() => {
    photoOrigin = origin; activePhoto = id;
    go('notes','photo');
    $('#gallery').hidden = true;
    const article = $('#photo-detail');
    article.hidden = false;
    article.innerHTML = '<div class="photo-cover"><img id="hero-photo" src="assets/' + id + '.jpg" alt="' + photo.alt + '"></div>' +
      '<header class="photo-bar"><button class="icon" id="back-photo" aria-label="返回' + (origin === 'inbox' ? '收集记录' : '图片目录') + '">' + icon('ArrowLeft') + '</button><h1 tabindex="-1">' + photo.name + '</h1><button class="text-button" id="original-photo">' + icon('Image') + '查看原图</button></header>' +
      '<div class="photo-body"><section><p class="crumb">' + icon('FolderOpen') + ' 知识库 / 附件 / 海岸影像</p><h2>取景记录</h2><p>' + photo.note + '</p></section>' +
      '<section><h2>文件信息</h2><dl class="metadata"><dt>文件名</dt><dd>' + photo.file + '</dd><dt>图像尺寸</dt><dd>1,024 × 768 px</dd><dt>文件大小</dt><dd>' + photo.size + '</dd><dt>位置</dt><dd>附件/海岸影像/' + photo.file + '</dd></dl></section>' +
      '<section><h2>现场备注</h2><p>' + photo.position + '。整理时保留原图，记录画面的光线、视角和沿途位置。</p></section><section><h2>关联收集</h2><p>海岸踏查的取景笔记 · 现场记录</p></section></div>';
    article.scrollTop = 0; foldCover();
    $('#back-photo').onclick = backPhoto;
    $('#original-photo').onclick = () => openDialog('image',photo.name,'<img class="original-photo" src="assets/' + id + '.jpg" alt="' + photo.alt + '">',{invoker:$('#original-photo')});
    focusAt($('.photo-bar h1'));
    return $('#hero-photo');
  });
}
function backPhoto() {
  if (!activePhoto) return;
  const id = activePhoto;
  photoSwap($('#hero-photo'),() => {
    const inbox = photoOrigin === 'inbox';
    $('#photo-detail').hidden = true; $('#gallery').hidden = false;
    activePhoto = null; go(inbox ? 'inbox' : 'notes','photo');
    const origin = inbox ? $('.photo-link') : $('[data-photo="' + id + '"]');
    focusAt(origin || $('#gallery h1'));
    return origin?.querySelector('img');
  });
}
function foldCover() {
  const article = $('#photo-detail'), cover = $('.photo-cover',article);
  if (cover) article.style.setProperty('--fold',Math.min(1,article.scrollTop / Math.max(1,cover.offsetHeight)));
}
function initLibrary() {
  $('#photos').innerHTML = photos.map(p => '<button class="gallery-card" data-photo="' + p.id + '"><img src="assets/' + p.id + '.jpg" alt="' + p.alt + '"><span class="file-caption"><span>' + icon('FileImage') + p.name + '</span><small>JPG · 1,024 × 768</small></span></button>').join('');
  $$('[data-photo]').forEach(el => { el.onclick = () => openPhoto(el.dataset.photo); });
  let frame = 0;
  $('#photo-detail').addEventListener('scroll',() => {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; foldCover(); });
  },{passive:true});
}
