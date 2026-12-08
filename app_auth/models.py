from django.db import models
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.core.exceptions import ValidationError


# Catálogo de centros de salud municipales (CESFAM)
class Establecimiento(models.Model):
    id_establecimiento = models.AutoField(primary_key=True)  
    nombre_cesfam = models.CharField(max_length=100) 

    class Meta:
        db_table = 'establecimiento'  # Nombre exacto de la tabla en PostgreSQL

    def __str__(self):
        return self.nombre_cesfam


# Manager personalizado para crear usuarios y superusuarios usando RUT en vez de username
class UsuarioBaseManager(BaseUserManager):
    def create_user(self, rut, password=None, **extra_fields):
        if not rut:
            raise ValueError('El RUT es obligatorio')
        # Instancia el usuario con su RUT y campos adicionales
        user = self.model(rut=rut, **extra_fields)
        # Encripta la contraseña con el algoritmo seguro de Django (PBKDF2 + salt)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_superuser(self, rut, password=None, **extra_fields):
        # Asegura permisos de administrador para el superusuario
        extra_fields.setdefault('is_staff', True)
        extra_fields.setdefault('is_superuser', True)
        return self.create_user(rut, password, **extra_fields)


# Tabla matriz de autenticación (hereda manejo de contraseñas y permisos de Django)
class UsuarioBase(AbstractBaseUser, PermissionsMixin):
    id_usuario = models.AutoField(primary_key=True)
    rut = models.CharField(max_length=12, unique=True)  # Identificador único para iniciar sesión
    correo_contacto = models.EmailField(max_length=100, null=True)
    is_active = models.BooleanField(default=True)  # Permite desactivar cuentas sin borrarlas
    is_staff = models.BooleanField(default=False)  # Permite acceso al panel /admin de Django
    intentos_fallidos = models.PositiveSmallIntegerField(default=0)  # Contador de intentos de login fallidos
    cuenta_bloqueada = models.BooleanField(default=False)  # Bloqueo preventivo tras 3 intentos fallidos

    # Conecta el manager personalizado al modelo
    objects = UsuarioBaseManager()

    # Indica a Django que el campo de login es 'rut'
    USERNAME_FIELD = 'rut'
    REQUIRED_FIELDS = []  # Campos extra obligatorios al crear superusuario por consola

    class Meta:
        db_table = 'usuario_base'

    def __str__(self):
        return self.rut


# Perfil extendido para ciudadanos (relación 1:1 con UsuarioBase)
class Paciente(models.Model):
    # Usa el mismo id_usuario como clave primaria y foránea (herencia multi-tabla)
    usuario = models.OneToOneField(
        UsuarioBase,
        on_delete=models.CASCADE,
        primary_key=True,
        db_column='id_usuario',
        related_name='paciente',
    )
    nombre_completo = models.CharField(max_length=100)

    class Meta:
        db_table = 'paciente'

    def __str__(self):
        return self.nombre_completo


# Perfil extendido para funcionarios del CESFAM / Dpto. de Salud (relación 1:1 con UsuarioBase)
class Funcionario(models.Model):
    # Roles permitidos según la matriz RBAC establecida
    ROLES = [
        ('Encargado OIRS', 'Encargado OIRS'),
        ('Unidad Técnica', 'Unidad Técnica'),
        ('Dirección', 'Dirección'),
    ]

    usuario = models.OneToOneField(
        UsuarioBase,
        on_delete=models.CASCADE,
        primary_key=True,
        db_column='id_usuario',
        related_name='funcionario',
    )
    # Nombre completo del funcionario para mostrarlo en el Dashboard y trazabilidad
    nombre_completo = models.CharField(max_length=100, default='Sin nombre')
    # Vincula al funcionario con su CESFAM (opcional solo para el rol Dirección)
    establecimiento = models.ForeignKey(
        Establecimiento,
        on_delete=models.PROTECT,  # Impide borrar un CESFAM si tiene funcionarios asociados
        db_column='id_establecimiento',
        related_name='funcionarios',
        null=True,
        blank=True,
    )
    rol_acceso = models.CharField(max_length=50, choices=ROLES)

    class Meta:
        db_table = 'funcionario'

    # Valida que Encargado OIRS y Unidad Técnica siempre tengan un recinto asignado
    def clean(self):
        super().clean()
        if self.rol_acceso != 'Dirección' and not self.establecimiento:
            raise ValidationError({
                'establecimiento': 'Debe asignar un establecimiento para este rol.'
            })

    def __str__(self):
        return f"{self.nombre_completo} - {self.rol_acceso}"