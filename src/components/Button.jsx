import './Button.css';

export default function Button({
  variant = 'primary',
  wide = false,
  icon: Icon,
  trailingIcon: TrailingIcon,
  children,
  ...props
}) {
  return (
    <button type="button" className={`button button--${variant}${wide ? ' button--wide' : ''}`} {...props}>
      {Icon && <Icon className="button__icon" aria-hidden="true" />}
      <span className="button__label">{children}</span>
      {TrailingIcon && (
        <span className="button__badge">
          <TrailingIcon className="button__icon" aria-hidden="true" />
        </span>
      )}
    </button>
  );
}
