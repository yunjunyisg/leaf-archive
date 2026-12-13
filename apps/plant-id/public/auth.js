const $ = (selector) => document.querySelector(selector);

export function renderAuth({ mode, registration }) {
  const register = mode === 'register';
  $('#auth-title').textContent = register ? '注册识植助手' : '登录识植助手';
  $('#auth-submit').textContent = register ? '注册并登录' : '登录';
  $('#auth-toggle').hidden = !registration;
  $('#auth-toggle').textContent = register ? '已有账号？登录' : '没有识植助手账号？注册';
  $('#password').autocomplete = register ? 'new-password' : 'current-password';
  $('#register-name').hidden = !register;
  const name = $('#display-name');
  name.disabled = !register;
  name.required = register;
  if (!register) name.value = '';
  $('#auth-error').textContent = '';
}

export function credentials(mode) {
  const values = { username: $('#username').value, password: $('#password').value };
  if (mode === 'register') values.displayName = $('#display-name').value.trim();
  return JSON.stringify(values);
}
