const form = document.querySelector('#login-form');
const password = document.querySelector('#password');
const togglePassword = document.querySelector('.toggle-password');
const status = document.querySelector('#form-status');
const submitButton = form.querySelector('.submit-button');

togglePassword.addEventListener('click', () => {
	const isPassword = password.type === 'password';
	password.type = isPassword ? 'text' : 'password';
	togglePassword.textContent = isPassword ? 'Ocultar' : 'Mostrar';
	togglePassword.setAttribute('aria-label', isPassword ? 'Ocultar contraseña' : 'Mostrar contraseña');
});

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	if (!form.checkValidity()) {
		form.reportValidity();
		return;
	}

	status.textContent = 'Iniciando sesión...';
	submitButton.disabled = true;

	try {
		const response = await fetch('/users/login', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				correo: form.email.value.trim(),
				password: form.password.value
			})
		});

		const data = await response.json().catch(() => ({}));
		if (!response.ok) {
			throw new Error(response.status === 401 ? 'Correo o contraseña incorrectos.' : (data.message || 'No se pudo iniciar sesión.'));
		}

		localStorage.setItem('bocadito_token', data.token);
		localStorage.setItem('bocadito_user', JSON.stringify(data.user));
		status.textContent = 'Sesión iniciada. Bienvenida a tu cocina.';
		// Regresa a la página que pidió el login (solo rutas internas)
		const next = new URLSearchParams(window.location.search).get('next');
		const destination = next && next.startsWith('/') && !next.startsWith('//') ? next : '/perfil.html';
		window.setTimeout(() => { window.location.href = destination; }, 800);
	} catch (error) {
		status.textContent = error.message || 'No se pudo conectar con el servidor.';
	} finally {
		submitButton.disabled = false;
	}
});
