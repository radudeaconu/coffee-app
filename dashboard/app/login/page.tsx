export default function LoginPage() {
  return (
    <div>
      <h1>Staff Login</h1>
      <form>
        <div>
          <label htmlFor="email">Email</label>
          <input id="email" type="email" placeholder="you@coffeechain.com" />
        </div>
        <div>
          <label htmlFor="password">Password</label>
          <input id="password" type="password" />
        </div>
        <button type="submit">Sign In</button>
      </form>
    </div>
  );
}
