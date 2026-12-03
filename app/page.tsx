import { currentUser } from '@/lib/auth';
import Dashboard from './ui';
export default async function Home() {const user=await currentUser();return <Dashboard initialUser={user?{email:user.email,name:user.name}:null}/>;}
