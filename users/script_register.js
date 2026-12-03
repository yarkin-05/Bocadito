const form = document.querySelector('#registration-form');
const password = document.querySelector('#password');
const confirmPassword = document.querySelector('#confirm-password');
const passwordToggles = document.querySelectorAll('.toggle-password');
const status = document.querySelector('#form-status');
const submitButton = form.querySelector('.submit-button');

passwordToggles.forEach((toggle) => {
	toggle.addEventListener('click', () => {
		const target = document.querySelector(`#${toggle.dataset.target}`);
		const isPassword = target.type === 'password';
		target.type = isPassword ? 'text' : 'password';
		toggle.textContent = isPassword ? 'Ocultar' : 'Mostrar';
		toggle.setAttribute('aria-label', isPassword ? 'Ocultar contraseña' : 'Mostrar contraseña');
	});
});

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	if (!form.checkValidity()) {
		form.reportValidity();
		return;
	}
	if (password.value !== confirmPassword.value) {
		confirmPassword.setCustomValidity('Las contraseñas no coinciden.');
		form.reportValidity();
		confirmPassword.setCustomValidity('');
		return;
	}

	status.textContent = 'Creando tu cuenta...';
	submitButton.disabled = true;

	try {
		const response = await fetch('/users/register', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				nombre: form.name.value.trim(),
				correo: form.email.value.trim(),
				password: form.password.value
			})
		});

		const data = await response.json().catch(() => ({}));
		if (!response.ok) {
			throw new Error(data.message || 'No se pudo crear la cuenta.');
		}

		status.textContent = 'Cuenta creada. Ya puedes iniciar sesión.';
		form.reset();
	} catch (error) {
		status.textContent = error.message || 'No se pudo conectar con el servidor.';
	} finally {
		submitButton.disabled = false;
	}
});
