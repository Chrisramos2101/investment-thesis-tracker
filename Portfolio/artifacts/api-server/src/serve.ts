import { app,attachAccounts } from "./portfolio";
if(process.env.CLERK_PUBLISHABLE_KEY || process.env.CLERK_SECRET_KEY){
 if(!process.env.CLERK_PUBLISHABLE_KEY?.startsWith("pk_test_") || !process.env.CLERK_SECRET_KEY?.startsWith("sk_test_")) throw Error("Use paired test keys");
 const location=new URL('./accounts.mjs',import.meta.url).href;
 const account=await import(location);
 await account.checkAccounts();
 attachAccounts(account.accounts);
}
app.listen(
  Number(process.env.PORT || 8080),
  process.env.TT_CONTAINER === "true" ||
    process.env.PUBLIC_ORIGIN?.startsWith("https:")
    ? "0.0.0.0"
    : "127.0.0.1",
);
