// admin.js
// ============================================
// IMPORTAR CONFIGURACIÓN
// ============================================
const SUPABASE_URL = CONFIG.SUPABASE_URL;
const SUPABASE_KEY = CONFIG.SUPABASE_KEY;

// ============================================
// INICIALIZACIÓN DE SUPABASE
// ============================================
const supabase = supabaseJs.createClient(SUPABASE_URL, SUPABASE_KEY);

// Variables globales
let clientesData = [];
let usuarioActual = null;
let clienteWhatsAppActual = null;
let intentosLogin = 0;
const MAX_INTENTOS = 5;

// ============================================
// SISTEMA DE AUTENTICACIÓN COMPLETO
// ============================================

/**
 * Verificar si el usuario admin por defecto existe
 * Si no existe, lo crea automáticamente
 */
async function verificarOCrearAdmin() {
    try {
        const { email, password } = CONFIG.DEFAULT_ADMIN;
        
        // Intentar iniciar sesión con el admin por defecto
        const { data, error } = await supabase.auth.signInWithPassword({
            email: email,
            password: password
        });
        
        if (error) {
            // Si el usuario no existe, crearlo
            if (error.message.includes('Invalid login credentials')) {
                console.log('🆕 Creando usuario administrador por defecto...');
                
                const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
                    email: email,
                    password: password,
                    options: {
                        data: {
                            nombre: 'Administrador',
                            rol: 'admin'
                        }
                    }
                });
                
                if (signUpError) {
                    console.error('❌ Error al crear admin:', signUpError);
                    mostrarToast('⚠️ No se pudo crear el administrador automáticamente. Intenta registrar uno manualmente.', 'error');
                    return false;
                }
                
                console.log('✅ Administrador creado exitosamente');
                mostrarToast('✅ Administrador creado. Usa: ' + email + ' / ' + password, 'success');
                return true;
            } else {
                console.error('❌ Error de autenticación:', error);
                return false;
            }
        }
        
        console.log('✅ Administrador verificado');
        return true;
    } catch (error) {
        console.error('❌ Error:', error);
        return false;
    }
}

/**
 * Registrar un nuevo administrador
 */
async function registrarAdministrador(email, password, nombre) {
    try {
        // Verificar que el email no esté registrado
        const { data: existingUser, error: checkError } = await supabase
            .from('usuarios')
            .select('email')
            .eq('email', email)
            .single();
        
        if (checkError && checkError.code !== 'PGRST116') {
            throw checkError;
        }
        
        if (existingUser) {
            throw new Error('Este email ya está registrado como administrador');
        }
        
        // Crear usuario en Auth
        const { data, error } = await supabase.auth.signUp({
            email: email,
            password: password,
            options: {
                data: {
                    nombre: nombre || 'Administrador',
                    rol: 'admin'
                }
            }
        });
        
        if (error) throw error;
        
        // Guardar en la tabla usuarios
        await supabase
            .from('usuarios')
            .insert([{
                id: data.user.id,
                email: email,
                nombre: nombre || 'Administrador',
                rol: 'admin'
            }]);
        
        mostrarToast('✅ Administrador registrado exitosamente', 'success');
        return true;
    } catch (error) {
        mostrarToast('❌ Error al registrar: ' + error.message, 'error');
        return false;
    }
}

/**
 * Iniciar sesión
 */
async function iniciarSesion(email, password) {
    try {
        // Verificar intentos fallidos
        if (intentosLogin >= MAX_INTENTOS) {
            mostrarToast('🔒 Demasiados intentos. Espera 5 minutos.', 'error');
            return false;
        }
        
        const { data, error } = await supabase.auth.signInWithPassword({
            email: email,
            password: password
        });
        
        if (error) {
            intentosLogin++;
            throw new Error(`Credenciales incorrectas (${intentosLogin}/${MAX_INTENTOS})`);
        }
        
        // Resetear intentos
        intentosLogin = 0;
        
        usuarioActual = data.user;
        
        // Obtener datos del usuario
        const { data: userData, error: userError } = await supabase
            .from('usuarios')
            .select('*')
            .eq('id', data.user.id)
            .single();
        
        if (!userError && userData) {
            usuarioActual.nombre = userData.nombre;
            usuarioActual.rol = userData.rol;
        }
        
        return true;
    } catch (error) {
        mostrarToast('❌ ' + error.message, 'error');
        return false;
    }
}

/**
 * Cerrar sesión
 */
async function cerrarSesion() {
    await supabase.auth.signOut();
    usuarioActual = null;
    document.getElementById('loginContainer').style.display = 'block';
    document.getElementById('panelContainer').style.display = 'none';
    document.getElementById('registroContainer').style.display = 'none';
    mostrarToast('Sesión cerrada', 'info');
}

// ============================================
// MOSTRAR FORMULARIOS
// ============================================
function mostrarLogin() {
    document.getElementById('loginContainer').style.display = 'block';
    document.getElementById('registroContainer').style.display = 'none';
    document.getElementById('panelContainer').style.display = 'none';
}

function mostrarRegistro() {
    document.getElementById('loginContainer').style.display = 'none';
    document.getElementById('registroContainer').style.display = 'block';
    document.getElementById('panelContainer').style.display = 'none';
}

function mostrarPanel() {
    document.getElementById('loginContainer').style.display = 'none';
    document.getElementById('registroContainer').style.display = 'none';
    document.getElementById('panelContainer').style.display = 'block';
}

// ============================================
// EVENT LISTENERS DE AUTENTICACIÓN
// ============================================

// Login
document.getElementById('loginForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    const email = document.getElementById('loginEmail').value;
    const password = document.getElementById('loginPassword').value;
    
    const success = await iniciarSesion(email, password);
    if (success) {
        mostrarPanel();
        document.getElementById('usuarioEmail').textContent = email;
        cargarDatos();
        mostrarToast('✅ Bienvenido, ' + (usuarioActual.nombre || 'Administrador'), 'success');
    }
});

// Registro de nuevo administrador
document.getElementById('registroForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    const nombre = document.getElementById('regNombre').value;
    const email = document.getElementById('regEmail').value;
    const password = document.getElementById('regPassword').value;
    const confirmPassword = document.getElementById('regConfirmPassword').value;
    
    if (password !== confirmPassword) {
        mostrarToast('❌ Las contraseñas no coinciden', 'error');
        return;
    }
    
    if (password.length < 6) {
        mostrarToast('❌ La contraseña debe tener al menos 6 caracteres', 'error');
        return;
    }
    
    const success = await registrarAdministrador(email, password, nombre);
    if (success) {
        // Limpiar formulario y mostrar login
        document.getElementById('registroForm').reset();
        mostrarLogin();
        // Intentar login automático
        const loginSuccess = await iniciarSesion(email, password);
        if (loginSuccess) {
            mostrarPanel();
            document.getElementById('usuarioEmail').textContent = email;
            cargarDatos();
            mostrarToast('✅ Registro exitoso. ¡Bienvenido!', 'success');
        }
    }
});

// ============================================
// INICIALIZAR APLICACIÓN
// ============================================
document.addEventListener('DOMContentLoaded', async function() {
    // Verificar si hay sesión activa
    const { data: { session } } = await supabase.auth.getSession();
    
    if (session) {
        usuarioActual = session.user;
        mostrarPanel();
        document.getElementById('usuarioEmail').textContent = session.user.email;
        cargarDatos();
        mostrarToast('✅ Sesión reanudada', 'info');
    } else {
        // Verificar/crear admin por defecto
        const adminExiste = await verificarOCrearAdmin();
        if (adminExiste) {
            mostrarLogin();
        } else {
            // Si falla la creación automática, mostrar registro
            mostrarRegistro();
            mostrarToast('⚠️ Registra un administrador para comenzar', 'info');
        }
    }
});